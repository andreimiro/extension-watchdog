import { Hono } from 'hono';
import type { AppEnv } from '../index';
import { allowedDeviceIds } from '../lib/seats';
import { hashToken, newToken } from '../lib/tokens';

/** Public device-facing API. Auth is the Authorization header, never cookies,
 *  so these routes answer CORS preflights instead of an Origin check. */
export const apiRoutes = new Hono<AppEnv>();

apiRoutes.post('/api/enroll', async (c) => {
  const limited = await c.env.RATE_LIMITER.limit({
    key: c.req.header('CF-Connecting-IP') ?? 'unknown',
  });
  if (!limited.success) {
    return c.json({ error: 'Too many requests' }, 429);
  }

  let body: { token?: unknown; label?: unknown };
  try {
    body = (await c.req.json()) as typeof body;
  } catch {
    return c.json({ error: 'Invalid request' }, 400);
  }
  const token = body?.token;
  const label = body?.label;
  if (typeof token !== 'string' || token.length === 0) {
    return c.json({ error: 'Invalid request' }, 400);
  }
  if (label !== undefined && typeof label !== 'string') {
    return c.json({ error: 'Invalid request' }, 400);
  }

  const tokenRow = await c.env.DB.prepare(
    'SELECT team_id FROM enrollment_tokens WHERE token_hash = ? AND revoked_at IS NULL',
  )
    .bind(await hashToken(token))
    .first<{ team_id: string }>();
  if (!tokenRow) {
    return c.json({ error: 'Invalid enrollment token' }, 401);
  }

  const team = await c.env.DB.prepare(
    'SELECT id, name, seat_limit FROM teams WHERE id = ?',
  )
    .bind(tokenRow.team_id)
    .first<{ id: string; name: string; seat_limit: number }>();
  if (!team) {
    return c.json({ error: 'Invalid enrollment token' }, 401);
  }

  const allowed = await allowedDeviceIds(c.env.DB, team.id, team.seat_limit);
  if (allowed.size >= team.seat_limit) {
    return c.json(
      { error: `Seat limit reached (${team.seat_limit} devices). Ask your admin to add seats.` },
      402,
    );
  }

  const deviceId = crypto.randomUUID();
  const deviceKey = newToken();
  const now = c.get('deps').now().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO devices (id, team_id, label, key_hash, enrolled_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(deviceId, team.id, typeof label === 'string' && label.trim() ? label.trim() : 'Device', await hashToken(deviceKey), now)
    .run();

  return c.json({ deviceId, deviceKey, teamName: team.name });
});
