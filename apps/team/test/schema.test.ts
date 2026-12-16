import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/index';
import { fakeDeps } from './helpers';

const TABLES = [
  'teams',
  'admins',
  'magic_links',
  'sessions',
  'enrollment_tokens',
  'devices',
  'device_items',
  'device_findings',
  'alert_channels',
  'alerts_sent',
  'stripe_events',
];

describe('schema', () => {
  it('creates all eleven tables', async () => {
    const rows = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_migrations'",
    ).all<{ name: string }>();
    const names = new Set((rows.results ?? []).map((row) => row.name));
    for (const table of TABLES) {
      expect(names, `missing table ${table}`).toContain(table);
    }
    expect(names.size).toBe(TABLES.length);
  });

  it('free teams start with a three-device seat limit', async () => {
    const row = await env.DB.prepare('SELECT plan, seat_limit FROM teams LIMIT 1').first();
    expect(row).toBeNull();
    const info = await env.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'teams'",
    ).first<{ sql: string }>();
    expect(info?.sql).toContain("plan TEXT NOT NULL DEFAULT 'free'");
    expect(info?.sql).toContain('seat_limit INTEGER NOT NULL DEFAULT 3');
  });
});

describe('health', () => {
  it('returns ok', async () => {
    const app = createApp(fakeDeps());
    const response = await app.request('/health', undefined, env);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('ok');
  });
});
