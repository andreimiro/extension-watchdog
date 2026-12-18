import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Context, Next } from 'hono';
import { SESSION_COOKIE, SESSION_TTL_DAYS } from '../env';
import type { AppEnv } from '../index';
import { hashToken, newToken } from './tokens';

export type AdminSession = { id: string; teamId: string; email: string };

/** Creates a 30-day session row and returns the raw cookie token. */
export async function createSession(
  db: D1Database,
  adminId: string,
  now: Date,
): Promise<string> {
  const token = newToken();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_DAYS * 86_400_000).toISOString();
  await db
    .prepare('INSERT INTO sessions (id_hash, admin_id, expires_at) VALUES (?, ?, ?)')
    .bind(await hashToken(token), adminId, expiresAt)
    .run();
  return token;
}

export function setSessionCookie(c: Context<AppEnv>, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_DAYS * 24 * 3600,
  });
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

/** Reads the session cookie, resolves the admin, or redirects to /login. */
export async function requireAdmin(c: Context<AppEnv>, next: Next): Promise<Response | void> {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const row = await c.env.DB.prepare(
      `SELECT s.expires_at AS expiresAt, s.id_hash AS idHash,
              a.id AS adminId, a.team_id AS teamId, a.email AS email
         FROM sessions s JOIN admins a ON a.id = s.admin_id
        WHERE s.id_hash = ?`,
    )
      .bind(await hashToken(token))
      .first<{ expiresAt: string; idHash: string; adminId: string; teamId: string; email: string }>();
    if (row && Date.parse(row.expiresAt) > c.get('deps').now().getTime()) {
      c.set('admin', { id: row.adminId, teamId: row.teamId, email: row.email });
      await next();
      return;
    }
  }
  return c.redirect('/login');
}

/**
 * Same-site guard: state-changing requests under /app must originate from
 * APP_ORIGIN (sessions are cookies, so foreign origins must not reach POSTs).
 */
export async function originGuard(c: Context<AppEnv>, next: Next): Promise<Response | void> {
  const safe = c.req.method === 'GET' || c.req.method === 'HEAD' || c.req.method === 'OPTIONS';
  if (safe || c.req.header('Origin') === c.env.APP_ORIGIN) {
    await next();
    return;
  }
  return c.text('Forbidden', 403);
}

/** Deletes session and magic-link rows that can no longer authenticate anyone.
 * Runs on the monthly cron so the tables do not grow forever. */
export async function purgeExpired(
  db: D1Database,
  now: Date,
): Promise<{ sessions: number; magicLinks: number }> {
  const iso = now.toISOString();
  const sessions = await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(iso).run();
  const magicLinks = await db
    .prepare('DELETE FROM magic_links WHERE used_at IS NOT NULL OR expires_at <= ?')
    .bind(iso)
    .run();
  return { sessions: sessions.meta.changes ?? 0, magicLinks: magicLinks.meta.changes ?? 0 };
}
