import { parseFeed } from '@watchdog/core';
import { env as testEnv, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

const TOKEN = 'test-admin-token';
const ID = 'gighmmpiobklfepjocnamgkkbiglidom';

const incident = {
  id: 'an-incident',
  title: 'A well-known extension changed hands',
  summary: 'The listed publisher changed and reviews collapsed. Cited reporting below.',
  publishedAt: '2026-12-16T12:00:00.000Z',
  extensionIds: [ID],
  sourceUrls: ['https://news.example/report'],
  severity: 'high',
};

async function post(path: string, body: unknown, token: string | null): Promise<Response> {
  return SELF.fetch(`https://example.com${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
}

async function trackedCount(): Promise<number> {
  const row = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM tracked').first<{ n: number }>();
  return row?.n ?? 0;
}

describe('admin api', () => {
  it('rejects a missing or wrong bearer token with 401', async () => {
    for (const token of [null, 'wrong-token']) {
      for (const path of ['/admin/track', '/admin/incidents', '/admin/publish']) {
        const response = await post(path, {}, token);
        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: 'Unauthorized' });
      }
    }
  });

  it('rejects an invalid id with 400 naming it and inserts nothing', async () => {
    const response = await post('/admin/track', { ids: [ID, 'not-a-valid-id!'] }, TOKEN);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid extension id: not-a-valid-id!' });
    expect(await trackedCount()).toBe(0);
  });

  it('tracks new ids and reports zero added on a second call', async () => {
    const first = await post('/admin/track', { ids: [ID] }, TOKEN);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ added: 1 });
    expect(await trackedCount()).toBe(1);

    const second = await post('/admin/track', { ids: [ID] }, TOKEN);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ added: 0 });
    expect(await trackedCount()).toBe(1);
  });

  it('stores an incident and the next feed contains it', async () => {
    const response = await post('/admin/incidents', incident, TOKEN);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });

    const feedObject = await testEnv.FEED.get('v1/feed.json');
    expect(feedObject).not.toBeNull();
    const feed = parseFeed(JSON.parse(await feedObject!.text()));
    expect(feed.incidents).toHaveLength(1);
    expect(feed.incidents[0]!.id).toBe('an-incident');
  });

  it('rejects an invalid incident with 400', async () => {
    const response = await post(
      '/admin/incidents',
      { ...incident, id: 'AN INVALID ID', severity: 'low' },
      TOKEN,
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain('id');
  });

  it('publishes on demand', async () => {
    await post('/admin/track', { ids: [ID] }, TOKEN);
    const response = await post('/admin/publish', {}, TOKEN);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ entries: 0, histories: 0 });
  });
});
