import { Hono } from 'hono';
import type { Context } from 'hono';
import { MAGIC_LINK_TTL_MINUTES } from '../env';
import type { AppEnv } from '../index';
import { createSession, setSessionCookie, clearSessionCookie } from '../lib/session';
import { hashToken, newToken } from '../lib/tokens';
import {
  CheckEmailPage,
  ExpiredLinkPage,
  LoginPage,
  RateLimitedPage,
  SignupPage,
} from '../views/Auth';
import { Layout } from '../views/Layout';

export const SIGNIN_SUBJECT = 'Your Extension Watchdog sign-in link';

/** RFC 3696 caps an email address at 254 characters. */
const MAX_EMAIL_CHARS = 254;

export const authRoutes = new Hono<AppEnv>();

authRoutes.get('/signup', (c) =>
  c.html(
    <Layout title="Create your team — Extension Watchdog">
      <SignupPage />
    </Layout>,
  ),
);

authRoutes.get('/login', (c) =>
  c.html(
    <Layout title="Sign in — Extension Watchdog">
      <LoginPage />
    </Layout>,
  ),
);

/**
 * Every sign-up and login triggers an email, so both are rate limited per IP
 * to keep the endpoint from being used to mail-bomb an address.
 */
async function rateLimited(c: Context<AppEnv>): Promise<Response | null> {
  const limited = await c.env.RATE_LIMITER.limit({
    key: c.req.header('CF-Connecting-IP') ?? 'unknown',
  });
  if (!limited.success) {
    return c.html(
      <Layout title="Slow down — Extension Watchdog">
        <RateLimitedPage />
      </Layout>,
      429,
    );
  }
  return null;
}

async function sendSigninLink(c: Context<AppEnv>, adminId: string, email: string): Promise<void> {
  const deps = c.get('deps');
  const now = deps.now();
  const token = newToken();
  const expiresAt = new Date(now.getTime() + MAGIC_LINK_TTL_MINUTES * 60_000).toISOString();
  await c.env.DB.prepare(
    'INSERT INTO magic_links (token_hash, admin_id, expires_at) VALUES (?, ?, ?)',
  )
    .bind(await hashToken(token), adminId, expiresAt)
    .run();
  await deps.email.send({
    to: [email],
    subject: SIGNIN_SUBJECT,
    text: [
      'Sign in to your Extension Watchdog team dashboard:',
      '',
      `${c.env.APP_ORIGIN}/auth/callback?token=${token}`,
      '',
      'The link expires in 15 minutes and works once.',
    ].join('\n'),
  });
}

authRoutes.post('/signup', async (c) => {
  const limited = await rateLimited(c);
  if (limited) return limited;

  const body = await c.req.parseBody();
  const email = String(body.email ?? '').trim().toLowerCase();
  const teamName = String(body.teamName ?? '').trim();
  if (!email.includes('@') || email.length > MAX_EMAIL_CHARS) {
    return c.html(
      <Layout title="Create your team — Extension Watchdog">
        <SignupPage />
        <p class="error">Enter a valid email address.</p>
      </Layout>,
      400,
    );
  }
  const existing = await c.env.DB.prepare('SELECT id FROM admins WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (existing) {
    await sendSigninLink(c, existing.id, email);
  } else {
    const now = c.get('deps').now();
    const teamId = crypto.randomUUID();
    const adminId = crypto.randomUUID();
    await c.env.DB.batch([
      c.env.DB.prepare(
        'INSERT INTO teams (id, name, created_at) VALUES (?, ?, ?)',
      ).bind(teamId, teamName || 'My team', now.toISOString()),
      c.env.DB.prepare(
        'INSERT INTO admins (id, team_id, email, created_at) VALUES (?, ?, ?, ?)',
      ).bind(adminId, teamId, email, now.toISOString()),
    ]);
    await sendSigninLink(c, adminId, email);
  }
  return c.html(
    <Layout title="Check your email — Extension Watchdog">
      <CheckEmailPage />
    </Layout>,
  );
});

authRoutes.post('/login', async (c) => {
  const limited = await rateLimited(c);
  if (limited) return limited;

  const body = await c.req.parseBody();
  const email = String(body.email ?? '').trim().toLowerCase();
  const existing =
    email.length <= MAX_EMAIL_CHARS
      ? await c.env.DB.prepare('SELECT id FROM admins WHERE email = ?')
          .bind(email)
          .first<{ id: string }>()
      : null;
  if (existing) {
    await sendSigninLink(c, existing.id, email);
  }
  return c.html(
    <Layout title="Check your email — Extension Watchdog">
      <CheckEmailPage />
    </Layout>,
  );
});

authRoutes.get('/auth/callback', async (c) => {
  const token = c.req.query('token') ?? '';
  const tokenHash = await hashToken(token);
  const now = c.get('deps').now();
  // Single-statement claim: two parallel logins cannot both consume one link.
  const claim = await c.env.DB.prepare(
    'UPDATE magic_links SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
  )
    .bind(now.toISOString(), tokenHash, now.toISOString())
    .run();
  if (claim.meta.changes !== 1) {
    return c.html(
      <Layout title="Link expired — Extension Watchdog">
        <ExpiredLinkPage />
      </Layout>,
      400,
    );
  }
  const row = await c.env.DB.prepare('SELECT admin_id FROM magic_links WHERE token_hash = ?')
    .bind(tokenHash)
    .first<{ admin_id: string }>();
  if (!row) {
    return c.html(
      <Layout title="Link expired — Extension Watchdog">
        <ExpiredLinkPage />
      </Layout>,
      400,
    );
  }
  const session = await createSession(c.env.DB, row.admin_id, now);
  setSessionCookie(c, session);
  return c.redirect('/app');
});

authRoutes.post('/logout', async (c) => {
  const cookie = c.req.header('Cookie') ?? '';
  const match = /(?:^|;\s*)wd_session=([^;]+)/.exec(cookie);
  if (match) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?')
      .bind(await hashToken(match[1]!))
      .run();
  }
  clearSessionCookie(c);
  return c.redirect('/login');
});
