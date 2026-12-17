import { Hono } from 'hono';
import { FindingSchema, LocalSnapshotSchema } from '@watchdog/core';
import { MAX_REPORT_BYTES, MAX_REPORT_ITEMS } from '../env';
import type { AppEnv } from '../index';
import { dispatchAlerts } from '../lib/alerts';
import { allowedDeviceIds } from '../lib/seats';
import { hashToken, newToken } from '../lib/tokens';

/** Public device-facing API. Auth is the Authorization header, never cookies,
 *  so these routes answer CORS preflights instead of an Origin check. */
export const apiRoutes = new Hono<AppEnv>();

/** Enrollment bodies are a token and a short label; anything bigger is abuse. */
const MAX_ENROLL_BYTES = 65_536;
const MAX_LABEL_CHARS = 200;

apiRoutes.post('/api/enroll', async (c) => {
  const limited = await c.env.RATE_LIMITER.limit({
    key: c.req.header('CF-Connecting-IP') ?? 'unknown',
  });
  if (!limited.success) {
    return c.json({ error: 'Too many requests' }, 429);
  }

  const raw = new Uint8Array(await c.req.arrayBuffer());
  if (raw.byteLength > MAX_ENROLL_BYTES) {
    return c.json({ error: 'Payload too large' }, 413);
  }

  let body: { token?: unknown; label?: unknown };
  try {
    body = JSON.parse(new TextDecoder().decode(raw)) as typeof body;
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
  if (typeof label === 'string' && label.trim().length > MAX_LABEL_CHARS) {
    return c.json({ error: 'Invalid request' }, 400);
  }

  const tokenHash = await hashToken(token);
  const tokenRow = await c.env.DB.prepare(
    'SELECT team_id FROM enrollment_tokens WHERE token_hash = ? AND revoked_at IS NULL',
  )
    .bind(tokenHash)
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

  const deviceId = crypto.randomUUID();
  const deviceKey = newToken();
  const deviceLabel = typeof label === 'string' && label.trim() ? label.trim() : 'Device';
  const now = c.get('deps').now().toISOString();
  // Single-statement claim: seat count and token validity are re-checked at
  // insert time, so parallel enrollments cannot both take the last seat or
  // slip past a concurrent revoke.
  const enroll = await c.env.DB.prepare(
    `INSERT INTO devices (id, team_id, label, key_hash, enrolled_at)
     SELECT ?, t.id, ?, ?, ?
     FROM teams t
     WHERE t.id = ?
       AND (SELECT COUNT(*) FROM devices d WHERE d.team_id = t.id AND d.removed_at IS NULL) < t.seat_limit
       AND EXISTS (SELECT 1 FROM enrollment_tokens k
                   WHERE k.team_id = t.id AND k.token_hash = ? AND k.revoked_at IS NULL)`,
  )
    .bind(deviceId, deviceLabel, await hashToken(deviceKey), now, team.id, tokenHash)
    .run();
  if (enroll.meta.changes !== 1) {
    // The claim lost: either the token was revoked or the seats filled while
    // this request was in flight. The follow-up read only picks the message.
    const stillValid = await c.env.DB.prepare(
      'SELECT 1 AS ok FROM enrollment_tokens WHERE token_hash = ? AND revoked_at IS NULL',
    )
      .bind(tokenHash)
      .first();
    if (!stillValid) {
      return c.json({ error: 'Invalid enrollment token' }, 401);
    }
    return c.json(
      { error: `Seat limit reached (${team.seat_limit} devices). Ask your admin to add seats.` },
      402,
    );
  }

  return c.json({ deviceId, deviceKey, teamName: team.name });
});

apiRoutes.post('/api/report', async (c) => {
  const raw = new Uint8Array(await c.req.arrayBuffer());
  if (raw.byteLength > MAX_REPORT_BYTES) {
    return c.json({ error: 'Payload too large' }, 413);
  }

  const auth = c.req.header('Authorization') ?? '';
  const match = /^Device ([0-9a-f-]{36}):([A-Za-z0-9_-]{43})$/.exec(auth);
  const deviceId = match?.[1];
  const deviceKey = match?.[2];
  if (!deviceId || !deviceKey) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  const device = await c.env.DB.prepare(
    'SELECT id, team_id FROM devices WHERE id = ? AND key_hash = ? AND removed_at IS NULL',
  )
    .bind(deviceId, await hashToken(deviceKey))
    .first<{ id: string; team_id: string }>();
  if (!device) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const team = await c.env.DB.prepare('SELECT seat_limit FROM teams WHERE id = ?')
    .bind(device.team_id)
    .first<{ seat_limit: number }>();
  const allowed =
    team && (await allowedDeviceIds(c.env.DB, device.team_id, team.seat_limit));
  if (!allowed || !allowed.has(device.id)) {
    return c.json({ error: 'Seat limit reached' }, 402);
  }

  let body: { inventory?: unknown; findings?: unknown };
  try {
    body = JSON.parse(new TextDecoder().decode(raw)) as typeof body;
  } catch {
    return c.json({ error: 'Invalid request' }, 400);
  }
  const inventory = LocalSnapshotSchema.array().safeParse(body?.inventory);
  const findings = FindingSchema.array().safeParse(body?.findings);
  if (
    !inventory.success ||
    !findings.success ||
    inventory.data.length > MAX_REPORT_ITEMS ||
    findings.data.length > MAX_REPORT_ITEMS
  ) {
    return c.json({ error: 'Invalid request' }, 400);
  }

  // A report may repeat an extension or a finding key (core can emit the
  // same key for two incidents published at once); the tables' primary keys
  // allow only one row per key, so dedupe before insert.
  const uniqueInventory = [...new Map(inventory.data.map((item) => [item.id, item])).values()];
  const uniqueFindings = [...new Map(findings.data.map((item) => [item.key, item])).values()];

  const now = c.get('deps').now().toISOString();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare('DELETE FROM device_items WHERE device_id = ?').bind(device.id),
    c.env.DB.prepare('DELETE FROM device_findings WHERE device_id = ?').bind(device.id),
  ];
  for (const item of uniqueInventory) {
    statements.push(
      c.env.DB.prepare(
        'INSERT INTO device_items (device_id, extension_id, data) VALUES (?, ?, ?)',
      ).bind(device.id, item.id, JSON.stringify(item)),
    );
  }
  for (const item of uniqueFindings) {
    statements.push(
      c.env.DB.prepare(
        'INSERT INTO device_findings (device_id, key, extension_id, severity, data) VALUES (?, ?, ?, ?, ?)',
      ).bind(device.id, item.key, item.extensionId, item.severity, JSON.stringify(item)),
    );
  }
  statements.push(
    c.env.DB.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').bind(now, device.id),
  );
  await c.env.DB.batch(statements);
  await dispatchAlerts(c.env, c.get('deps'), device.team_id, uniqueFindings);

  return c.body(null, 204);
});
