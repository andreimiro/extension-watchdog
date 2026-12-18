import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { runScheduled } from '../src/index';
import { createTeamAndAdmin, fakeDeps, fakeEnv } from './helpers';

async function count(e: Env, sql: string, ...params: unknown[]): Promise<number> {
  const row = await e.DB.prepare(sql)
    .bind(...params)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

describe('scheduled handler', () => {
  it('purges expired sessions and used or expired magic links, keeps valid rows', async () => {
    const e = fakeEnv();
    const { adminId } = await createTeamAndAdmin(e, 'owner@example.com');
    await e.DB.batch([
      e.DB.prepare('INSERT INTO sessions (id_hash, admin_id, expires_at) VALUES (?, ?, ?)').bind(
        'a'.repeat(64),
        adminId,
        '2026-12-01T00:00:00.000Z',
      ),
      e.DB.prepare('INSERT INTO sessions (id_hash, admin_id, expires_at) VALUES (?, ?, ?)').bind(
        'b'.repeat(64),
        adminId,
        '2027-01-15T00:00:00.000Z',
      ),
      e.DB.prepare(
        'INSERT INTO magic_links (token_hash, admin_id, expires_at, used_at) VALUES (?, ?, ?, ?)',
      ).bind('c'.repeat(64), adminId, '2026-12-20T12:00:00.000Z', '2026-12-16T12:05:00.000Z'),
      e.DB.prepare(
        'INSERT INTO magic_links (token_hash, admin_id, expires_at, used_at) VALUES (?, ?, ?, NULL)',
      ).bind('d'.repeat(64), adminId, '2026-12-10T00:00:00.000Z'),
      e.DB.prepare(
        'INSERT INTO magic_links (token_hash, admin_id, expires_at, used_at) VALUES (?, ?, ?, NULL)',
      ).bind('e'.repeat(64), adminId, '2026-12-20T12:00:00.000Z'),
    ]);

    // fakeDeps now() is 2026-12-16T12:00:00.000Z: only the 'b' session and
    // the unused 'e' link (expires later) can still authenticate.
    await runScheduled(e, fakeDeps());

    expect(await count(e, 'SELECT COUNT(*) AS n FROM sessions')).toBe(2);
    expect(await count(e, 'SELECT COUNT(*) AS n FROM sessions WHERE id_hash = ?', 'a'.repeat(64))).toBe(0);
    expect(await count(e, 'SELECT COUNT(*) AS n FROM sessions WHERE id_hash = ?', 'b'.repeat(64))).toBe(1);
    expect(await count(e, 'SELECT COUNT(*) AS n FROM magic_links')).toBe(1);
    expect(await count(e, 'SELECT COUNT(*) AS n FROM magic_links WHERE token_hash = ?', 'e'.repeat(64))).toBe(1);
  });
});
