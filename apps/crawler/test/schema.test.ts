import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

describe('worker scaffold and schema', () => {
  it('creates the tracked, snapshots, signals, incidents and meta tables', async () => {
    const result = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{
      name: string;
    }>();
    const names = (result.results ?? []).map((row) => row.name);
    for (const table of ['tracked', 'snapshots', 'signals', 'incidents', 'meta']) {
      expect(names).toContain(table);
    }
  });

  it('answers GET /health with 200 ok', async () => {
    const response = await SELF.fetch('https://example.com/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});
