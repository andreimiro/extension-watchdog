import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { createApp, type AppDeps } from '../src/index';
import { allowedDeviceIds } from '../src/lib/seats';
import {
  createTeamAndAdmin,
  fakeEmail,
  fakeEnv,
  fakeFetch,
  fakeStripe,
  ORIGIN,
  TOKEN_RE,
} from './helpers';

function setup() {
  const deps: AppDeps = {
    email: fakeEmail(),
    stripe: () => fakeStripe(),
    fetch: fakeFetch(),
    now: () => new Date('2026-12-16T12:00:00.000Z'),
  };
  return { app: createApp(deps), e: fakeEnv() };
}

async function postJson(app: ReturnType<typeof createApp>, e: Env, path: string, body: unknown) {
  return app.request(
    path,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    e,
  );
}

async function createToken(
  app: ReturnType<typeof createApp>,
  e: Env,
  session: string,
  label = 'Staff laptops',
): Promise<string> {
  const response = await app.request(
    '/app/enroll/tokens',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: `wd_session=${session}`,
        Origin: ORIGIN,
      },
      body: `label=${encodeURIComponent(label)}`,
    },
    e,
  );
  expect(response.status).toBe(200);
  const html = await response.text();
  const match = TOKEN_RE.exec(html);
  expect(match, 'token rendered in the response').not.toBeNull();
  // Exactly once: nowhere else in the page does the raw token appear.
  expect(html.split(match![1]!).length - 1).toBe(1);
  return match![1]!;
}

describe('enrollment tokens', () => {
  it('shows the token once and stores only its hash', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');

    const token = await createToken(app, e, sessionToken);
    const response = await app.request(
      '/app/enroll',
      { headers: { Cookie: `wd_session=${sessionToken}` } },
      e,
    );
    const html = await response.text();
    // Shown once at creation: the listing never repeats a raw token.
    expect(html).not.toContain(token);
    expect(html).toContain('Staff laptops');

    const row = await e.DB.prepare('SELECT token_hash FROM enrollment_tokens WHERE team_id = ?')
      .bind(teamId)
      .first<{ token_hash: string }>();
    expect(row!.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.token_hash).not.toContain(token);
  });

  it('revoked tokens reject new enrollments but keep enrolled devices', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const token = await createToken(app, e, sessionToken);

    const enrolled = await postJson(app, e, '/api/enroll', { token, label: 'Laptop 1' });
    expect(enrolled.status).toBe(200);
    const { deviceId, deviceKey, teamName } = (await enrolled.json()) as {
      deviceId: string;
      deviceKey: string;
      teamName: string;
    };
    expect(deviceId).toMatch(/^[0-9a-f-]{36}$/);
    expect(deviceKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(teamName).toBe('Acme owner@example.com');

    const tokenRow = await e.DB.prepare(
      'SELECT id, token_hash FROM enrollment_tokens WHERE team_id = ?',
    )
      .bind(teamId)
      .first<{ id: string; token_hash: string }>();

    const revoke = await app.request(
      `/app/enroll/tokens/${tokenRow!.id}/revoke`,
      { method: 'POST', headers: { Cookie: `wd_session=${sessionToken}`, Origin: ORIGIN } },
      e,
    );
    expect(revoke.status).toBe(302);

    const rejected = await postJson(app, e, '/api/enroll', { token, label: 'Laptop 2' });
    expect(rejected.status).toBe(401);
    expect(await rejected.json()).toEqual({ error: 'Invalid enrollment token' });

    const allowed = await allowedDeviceIds(e.DB, teamId, 3);
    expect([...allowed]).toEqual([deviceId]);
    // The enrolled device key keeps working (its hash is what authorizes it).
    const stored = await e.DB.prepare('SELECT key_hash FROM devices WHERE id = ?')
      .bind(deviceId)
      .first<{ key_hash: string }>();
    expect(stored!.key_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('POST /api/enroll', () => {
  it('enrolls devices up to the free seat limit and then returns 402', async () => {
    const { app, e } = setup();
    const { sessionToken } = await createTeamAndAdmin(e, 'owner@example.com');
    const token = await createToken(app, e, sessionToken);

    for (let i = 1; i <= 3; i++) {
      const response = await postJson(app, e, '/api/enroll', { token, label: `Laptop ${i}` });
      expect(response.status).toBe(200);
    }
    const fourth = await postJson(app, e, '/api/enroll', { token, label: 'Laptop 4' });
    expect(fourth.status).toBe(402);
    expect(await fourth.json()).toEqual({
      error: 'Seat limit reached (3 devices). Ask your admin to add seats.',
    });
  });

  it('enrolls exactly one device when two parallel enrollments race for the last seat', async () => {
    const { app, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const token = await createToken(app, e, sessionToken);

    for (let i = 1; i <= 2; i++) {
      const response = await postJson(app, e, '/api/enroll', { token, label: `Laptop ${i}` });
      expect(response.status).toBe(200);
    }
    const [first, second] = await Promise.all([
      postJson(app, e, '/api/enroll', { token, label: 'Laptop 3' }),
      postJson(app, e, '/api/enroll', { token, label: 'Laptop 4' }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 402]);
    expect([...(await allowedDeviceIds(e.DB, teamId, 3))]).toHaveLength(3);
  });

  it('rejects an invalid body with 400', async () => {
    const { app, e } = setup();
    const response = await postJson(app, e, '/api/enroll', { label: 'no token' });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid request' });
  });

  it('rejects a body over 64 KB with 413', async () => {
    const { app, e } = setup();
    const response = await postJson(app, e, '/api/enroll', {
      token: 'x',
      label: 'y'.repeat(70_000),
    });
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'Payload too large' });
  });

  it('rejects a label over 200 characters with 400', async () => {
    const { app, e } = setup();
    const response = await postJson(app, e, '/api/enroll', { token: 'x', label: 'y'.repeat(201) });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid request' });
  });

  it('rate limits enrollments per IP', async () => {
    const { app } = setup();
    const e = fakeEnv({
      RATE_LIMITER: {
        async limit() {
          return { success: false };
        },
      },
    });
    const response = await postJson(app, e, '/api/enroll', { token: 'x', label: 'y' });
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: 'Too many requests' });
  });

  it('answers CORS preflight with 204 and open CORS headers', async () => {
    const { app, e } = setup();
    const response = await app.request('/api/enroll', { method: 'OPTIONS' }, e);
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe('Authorization, Content-Type');
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
  });
});
