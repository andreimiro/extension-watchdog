import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { createApp, type AppDeps } from '../src/index';
import { createTeamAndAdmin, fakeEmail, fakeEnv, fakeFetch, fakeStripe, type FakeEmail } from './helpers';

const ORIGIN = 'https://team.watchdog.example';
const TOKEN_RE = /token=([A-Za-z0-9_-]{43})/;

function setup() {
  const email = fakeEmail();
  let now = new Date('2026-12-16T12:00:00.000Z');
  const deps: AppDeps = {
    email,
    stripe: () => fakeStripe(),
    fetch: fakeFetch(),
    now: () => now,
  };
  return {
    app: createApp(deps),
    email,
    e: fakeEnv(),
    advance(minutes: number) {
      now = new Date(now.getTime() + minutes * 60_000);
    },
  };
}

async function postForm(
  app: ReturnType<typeof createApp>,
  e: Env,
  path: string,
  fields: Record<string, string>,
): Promise<Response> {
  return app.request(
    path,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
    },
    e,
  );
}

function tokenFrom(email: FakeEmail, index = 0): string {
  const match = TOKEN_RE.exec(email.sent[index]!.text);
  expect(match, 'email contains a callback token').not.toBeNull();
  return match![1]!;
}

async function count(e: Env, sql: string, ...params: unknown[]): Promise<number> {
  const row = await e.DB.prepare(sql)
    .bind(...params)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

describe('signup', () => {
  it('creates one team and one admin and emails a callback link', async () => {
    const { app, email, e } = setup();
    const response = await postForm(app, e, '/signup', {
      email: 'owner@example.com',
      teamName: 'Acme',
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Check your email.');

    expect(email.sent.length).toBe(1);
    const message = email.sent[0]!;
    expect(message.to).toEqual(['owner@example.com']);
    expect(message.subject).toBe('Your Extension Watchdog sign-in link');
    expect(message.text).toContain(`${ORIGIN}/auth/callback?token=`);

    expect(await count(e, 'SELECT COUNT(*) AS n FROM teams')).toBe(1);
    expect(
      await count(e, 'SELECT COUNT(*) AS n FROM admins WHERE email = ?', 'owner@example.com'),
    ).toBe(1);
    // The token itself is never stored, only its hash.
    expect(await count(e, 'SELECT COUNT(*) AS n FROM magic_links')).toBe(1);
    const stored = await e.DB.prepare('SELECT token_hash FROM magic_links').first<{
      token_hash: string;
    }>();
    expect(stored!.token_hash).not.toContain(tokenFrom(email));
    expect(stored!.token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('with an existing admin email sends a login link and creates no team', async () => {
    const { app, email, e } = setup();
    await postForm(app, e, '/signup', { email: 'owner@example.com', teamName: 'Acme' });
    email.sent.length = 0;
    const response = await postForm(app, e, '/signup', {
      email: 'owner@example.com',
      teamName: 'Other',
    });
    expect(await response.text()).toContain('Check your email.');
    expect(email.sent.length).toBe(1);
    expect(await count(e, 'SELECT COUNT(*) AS n FROM teams')).toBe(1);
  });
});

describe('login', () => {
  it('for an unknown email shows the same copy and sends nothing', async () => {
    const { app, email, e } = setup();
    const response = await postForm(app, e, '/login', { email: 'nobody@example.com' });
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Check your email.');
    expect(email.sent.length).toBe(0);
  });

  it('for a known admin emails a sign-in link', async () => {
    const { app, email, e } = setup();
    await postForm(app, e, '/signup', { email: 'owner@example.com', teamName: 'Acme' });
    email.sent.length = 0;
    const response = await postForm(app, e, '/login', { email: 'owner@example.com' });
    expect(await response.text()).toContain('Check your email.');
    expect(email.sent.length).toBe(1);
    expect(email.sent[0]!.text).toContain(`${ORIGIN}/auth/callback?token=`);
  });
});

describe('auth callback', () => {
  it('sets the session cookie and redirects to the app', async () => {
    const { app, email, e } = setup();
    await postForm(app, e, '/signup', { email: 'owner@example.com', teamName: 'Acme' });
    const token = tokenFrom(email);

    const response = await app.request(`/auth/callback?token=${token}`, undefined, e);
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/app');
    const cookie = response.headers.get('Set-Cookie') ?? '';
    expect(cookie).toContain('wd_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Max-Age=2592000');

    // The granted session reaches the app.
    const session = /wd_session=([^;]+)/.exec(cookie)![1]!;
    const appPage = await app.request('/app', { headers: { Cookie: `wd_session=${session}` } }, e);
    expect(appPage.status).toBe(200);
  });

  it('rejects a reused link with the expired copy and no session', async () => {
    const { app, email, e } = setup();
    await postForm(app, e, '/signup', { email: 'owner@example.com', teamName: 'Acme' });
    const token = tokenFrom(email);
    await app.request(`/auth/callback?token=${token}`, undefined, e);

    const second = await app.request(`/auth/callback?token=${token}`, undefined, e);
    expect(second.status).toBe(400);
    expect(await second.text()).toContain('This link has expired or was already used.');
    expect(second.headers.get('Set-Cookie')).toBeNull();
  });

  it('rejects a link older than 15 minutes', async () => {
    const { app, email, e, advance } = setup();
    await postForm(app, e, '/signup', { email: 'owner@example.com', teamName: 'Acme' });
    const token = tokenFrom(email);
    advance(16);

    const response = await app.request(`/auth/callback?token=${token}`, undefined, e);
    expect(response.status).toBe(400);
    expect(await response.text()).toContain('This link has expired or was already used.');
    expect(await count(e, 'SELECT COUNT(*) AS n FROM sessions')).toBe(0);
  });
});

describe('app guard', () => {
  it('blocks a POST under /app with a foreign Origin', async () => {
    const { app, e } = setup();
    const response = await app.request(
      '/app/anything',
      {
        method: 'POST',
        headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
        body: '{}',
      },
      e,
    );
    expect(response.status).toBe(403);
  });

  it('redirects GET /app to /login without a session', async () => {
    const { app, e } = setup();
    const response = await app.request('/app', undefined, e);
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/login');
  });
});

describe('logout guard', () => {
  it('blocks a POST /logout with a foreign Origin and keeps the session', async () => {
    const { app, e } = setup();
    const { sessionToken } = await createTeamAndAdmin(e, 'owner@example.com');

    const response = await app.request(
      '/logout',
      {
        method: 'POST',
        headers: { Cookie: `wd_session=${sessionToken}`, Origin: 'https://evil.example' },
      },
      e,
    );
    expect(response.status).toBe(403);
    const row = await e.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first<{ n: number }>();
    expect(row!.n).toBe(1);
  });

  it('logs out with the dashboard Origin', async () => {
    const { app, e } = setup();
    const { sessionToken } = await createTeamAndAdmin(e, 'owner@example.com');

    const response = await app.request(
      '/logout',
      {
        method: 'POST',
        headers: { Cookie: `wd_session=${sessionToken}`, Origin: ORIGIN },
      },
      e,
    );
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/login');
    expect(response.headers.get('Set-Cookie')).toContain('wd_session=');
    const row = await e.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first<{ n: number }>();
    expect(row!.n).toBe(0);
  });
});

describe('abuse limits', () => {
  it('rate limits signup and login per IP', async () => {
    const { app, email } = setup();
    const e = fakeEnv({
      RATE_LIMITER: {
        async limit() {
          return { success: false };
        },
      },
    });
    for (const path of ['/signup', '/login']) {
      const response = await postForm(app, e, path, { email: 'owner@example.com', teamName: 'Acme' });
      expect(response.status, path).toBe(429);
      expect(await response.text()).toContain('Too many requests.');
    }
    expect(email.sent.length).toBe(0);
    expect(await count(e, 'SELECT COUNT(*) AS n FROM teams')).toBe(0);
  });

  it('rejects an oversized email on signup and stays silent on login', async () => {
    const { app, email, e } = setup();
    const long = `${'a'.repeat(300)}@example.com`;

    const signup = await postForm(app, e, '/signup', { email: long, teamName: 'Acme' });
    expect(signup.status).toBe(400);
    expect(await signup.text()).toContain('Enter a valid email address.');
    expect(await count(e, 'SELECT COUNT(*) AS n FROM teams')).toBe(0);

    const login = await postForm(app, e, '/login', { email: long });
    expect(login.status).toBe(200);
    expect(await login.text()).toContain('Check your email.');
    expect(email.sent.length).toBe(0);
  });
});
