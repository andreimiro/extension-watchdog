import { Hono } from 'hono';
import type { AppEnv } from '../index';
import { hashToken, newToken } from '../lib/tokens';
import type { TokenRow } from '../views/Tokens';
import { EnrollPage } from '../views/Tokens';
import { Layout } from '../views/Layout';

const TITLE = 'Enroll devices — Extension Watchdog';

export const appRoutes = new Hono<AppEnv>();

async function tokensFor(db: D1Database, teamId: string): Promise<TokenRow[]> {
  const rows = await db
    .prepare(
      `SELECT id, label, created_at, revoked_at FROM enrollment_tokens
        WHERE team_id = ? ORDER BY created_at DESC, id`,
    )
    .bind(teamId)
    .all<TokenRow>();
  return rows.results ?? [];
}

appRoutes.get('/enroll', async (c) => {
  const admin = c.get('admin')!;
  return c.html(
    <Layout title={TITLE}>
      <EnrollPage tokens={await tokensFor(c.env.DB, admin.teamId)} created={null} />
    </Layout>,
  );
});

appRoutes.post('/enroll/tokens', async (c) => {
  const admin = c.get('admin')!;
  const body = await c.req.parseBody();
  const label = String(body.label ?? '').trim() || 'Token';
  const token = newToken();
  await c.env.DB.prepare(
    'INSERT INTO enrollment_tokens (id, team_id, token_hash, label, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(
      crypto.randomUUID(),
      admin.teamId,
      await hashToken(token),
      label,
      c.get('deps').now().toISOString(),
    )
    .run();
  return c.html(
    <Layout title={TITLE}>
      <EnrollPage tokens={await tokensFor(c.env.DB, admin.teamId)} created={token} />
    </Layout>,
  );
});

appRoutes.post('/enroll/tokens/:id/revoke', async (c) => {
  const admin = c.get('admin')!;
  await c.env.DB.prepare(
    'UPDATE enrollment_tokens SET revoked_at = ? WHERE id = ? AND team_id = ? AND revoked_at IS NULL',
  )
    .bind(c.get('deps').now().toISOString(), c.req.param('id'), admin.teamId)
    .run();
  return c.redirect('/app/enroll');
});
