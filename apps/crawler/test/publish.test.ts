import { parseFeed, verifyFeed, type StoreSnapshot } from '@watchdog/core';
import { env as testEnv } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { insertSignals, insertSnapshot } from '../src/db';
import { buildFeed, compressHistory, publish } from '../src/publish';
import { TEST_PUBLIC_KEY_HEX } from './keys';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-16T12:00:00.000Z');
const A = 'a'.repeat(32);
const B = 'b'.repeat(32);

function snapshot(overrides: Partial<StoreSnapshot> = {}): StoreSnapshot {
  return {
    capturedAt: NOW.toISOString(),
    version: '1.0.0',
    publisher: { name: 'Jane Dev', website: 'https://janedev.example', email: 'jane@janedev.example', verified: true },
    users: 1000,
    rating: 4.5,
    ratingCount: 100,
    featured: false,
    permissions: ['storage'],
    hostPermissions: [],
    listed: true,
    ...overrides,
  };
}

async function track(id: string): Promise<void> {
  await testEnv.DB.prepare('INSERT OR IGNORE INTO tracked (id, added_at) VALUES (?, ?)').bind(id, NOW.toISOString()).run();
}

async function seedIncident(id: string): Promise<void> {
  const incident = {
    id,
    title: 'An incident',
    summary: 'What happened, with citations.',
    publishedAt: NOW.toISOString(),
    extensionIds: [A],
    sourceUrls: ['https://news.example/hijack'],
    severity: 'high',
  };
  await testEnv.DB.prepare('INSERT INTO incidents (id, published_at, data) VALUES (?, ?, ?)')
    .bind(id, incident.publishedAt, JSON.stringify(incident))
    .run();
}

async function snapshotRows(id: string): Promise<number> {
  const row = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM snapshots WHERE id = ?').bind(id).first<{ n: number }>();
  return row?.n ?? 0;
}

const silentFetch = (async () => new Response('', { status: 200 })) as unknown as typeof fetch;

describe('publish', () => {
  it('signs the feed, includes the 180-day signal window and incidents', async () => {
    await track(A);
    await track(B);
    await insertSnapshot(testEnv.DB, A, new Date(NOW.getTime() - 10 * DAY).toISOString(), 'Item A', snapshot());
    await insertSnapshot(testEnv.DB, A, new Date(NOW.getTime() - 1 * DAY).toISOString(), 'Item A', snapshot({ rating: 4.4 }));
    await insertSnapshot(testEnv.DB, B, new Date(NOW.getTime() - 5 * DAY).toISOString(), 'Item B', snapshot({ version: '2.0.0' }));
    await insertSignals(testEnv.DB, A, [
      { kind: 'owner_changed', detectedAt: new Date(NOW.getTime() - 180 * DAY).toISOString(), from: snapshot().publisher, to: snapshot().publisher },
    ]);
    await insertSignals(testEnv.DB, A, [
      { kind: 'owner_changed', detectedAt: new Date(NOW.getTime() - 181 * DAY).toISOString(), from: snapshot().publisher, to: snapshot().publisher },
    ]);
    await seedIncident('an-incident');

    const result = await publish(testEnv as unknown as Env, { fetch: silentFetch, now: NOW });
    expect(result).toEqual({ entries: 2, histories: 2 });

    const feedObject = await testEnv.FEED.get('v1/feed.json');
    expect(feedObject).not.toBeNull();
    expect(feedObject!.httpMetadata!.contentType).toBe('application/json');
    expect(feedObject!.httpMetadata!.cacheControl).toBe('public, max-age=3600');
    const feedBytes = new Uint8Array(await feedObject!.arrayBuffer());
    const sigObject = await testEnv.FEED.get('v1/feed.json.sig');
    const signature = await sigObject!.text();

    const feed = parseFeed(JSON.parse(new TextDecoder().decode(feedBytes)));
    expect(feed.entries.map((entry) => entry.id)).toEqual([A, B]);
    // The latest snapshot is the most recent one.
    expect(feed.entries[0]!.latest.rating).toBe(4.4);
    // Exactly one signal: the 181-day-old one is outside the window.
    expect(feed.entries[0]!.signals).toHaveLength(1);
    expect(feed.incidents).toHaveLength(1);
    expect(feed.incidents[0]!.id).toBe('an-incident');

    expect(await verifyFeed(feedBytes, signature, TEST_PUBLIC_KEY_HEX)).toBe(true);
    const tampered = new Uint8Array(feedBytes);
    tampered[20] = (tampered[20]! + 1) % 256;
    expect(await verifyFeed(tampered, signature, TEST_PUBLIC_KEY_HEX)).toBe(false);
  });

  it('publishes a valid signed empty feed from an empty database', async () => {
    const result = await publish(testEnv as unknown as Env, { fetch: silentFetch, now: NOW });
    expect(result).toEqual({ entries: 0, histories: 0 });
    const feedObject = await testEnv.FEED.get('v1/feed.json');
    const feedBytes = new Uint8Array(await feedObject!.arrayBuffer());
    const signature = await (await testEnv.FEED.get('v1/feed.json.sig'))!.text();
    const feed = parseFeed(JSON.parse(new TextDecoder().decode(feedBytes)));
    expect(feed.entries).toEqual([]);
    expect(feed.incidents).toEqual([]);
    expect(await verifyFeed(feedBytes, signature, TEST_PUBLIC_KEY_HEX)).toBe(true);
  });

  it('writes no history files when nothing new was crawled since the last publish', async () => {
    await track(A);
    await insertSnapshot(testEnv.DB, A, new Date(NOW.getTime() - DAY).toISOString(), 'Item A', snapshot());
    const first = await publish(testEnv as unknown as Env, { fetch: silentFetch, now: NOW });
    expect(first.histories).toBe(1);
    const second = await publish(testEnv as unknown as Env, { fetch: silentFetch, now: new Date(NOW.getTime() + 60 * 1000) });
    expect(second).toEqual({ entries: 1, histories: 0 });
  });

  it('posts once to the Pages deploy hook when configured', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetchFn = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method ?? 'GET' });
      return new Response('', { status: 200 });
    }) as unknown as typeof fetch;
    const env = { ...(testEnv as unknown as Env), PAGES_DEPLOY_HOOK: 'https://deploy.example/hook' };
    await publish(env, { fetch: fetchFn, now: NOW });
    expect(calls).toEqual([{ url: 'https://deploy.example/hook', method: 'POST' }]);
  });

  it('deletes snapshots older than 400 days', async () => {
    await track(A);
    await insertSnapshot(testEnv.DB, A, new Date(NOW.getTime() - 401 * DAY).toISOString(), 'Item A', snapshot());
    await insertSnapshot(testEnv.DB, A, new Date(NOW.getTime() - 100 * DAY).toISOString(), 'Item A', snapshot());
    await publish(testEnv as unknown as Env, { fetch: silentFetch, now: NOW });
    expect(await snapshotRows(A)).toBe(1);
  });
});

describe('compressHistory', () => {
  it('keeps the first snapshot of each equal run', () => {
    const a1 = snapshot({ capturedAt: '2026-01-01T00:00:00.000Z' });
    const a2 = snapshot({ capturedAt: '2026-02-01T00:00:00.000Z', users: 2000 }); // users change only
    const b1 = snapshot({ capturedAt: '2026-03-01T00:00:00.000Z', version: '2.0.0' });
    const b2 = snapshot({ capturedAt: '2026-04-01T00:00:00.000Z', version: '2.0.0', users: 3000 });
    expect(compressHistory([a1, a2, b1, b2])).toEqual([a1, b1]);
  });

  it('keeps every snapshot of a growing feed', () => {
    const a = snapshot();
    const b = snapshot({ version: '2.0.0' });
    const c = snapshot({ version: '3.0.0' });
    expect(compressHistory([a, b, c])).toEqual([a, b, c]);
  });
});

describe('buildFeed', () => {
  it('sorts entries by id', async () => {
    await track(B);
    await track(A);
    await insertSnapshot(testEnv.DB, B, NOW.toISOString(), 'Item B', snapshot());
    await insertSnapshot(testEnv.DB, A, NOW.toISOString(), 'Item A', snapshot());
    const feed = await buildFeed(testEnv.DB, NOW);
    expect(feed.entries.map((entry) => entry.id)).toEqual([A, B]);
  });
});
