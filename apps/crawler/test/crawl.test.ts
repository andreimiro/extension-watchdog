import { strToU8, zipSync } from 'fflate';
import type { StoreSnapshot } from '@watchdog/core';
import { env as testEnv } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { crawlBatch } from '../src/crawl';
import { nextBatch } from '../src/db';
import verifiedFeaturedHtml from './fixtures/listings/verified-featured.html?raw';
import removedHtml from './fixtures/listings/removed.html?raw';

const ID = 'gighmmpiobklfepjocnamgkkbiglidom';
const T0 = new Date('2026-12-16T12:00:00.000Z');
const T1 = new Date('2026-12-16T13:00:00.000Z');
const T2 = new Date('2026-12-16T14:00:00.000Z');
const T3 = new Date('2026-12-16T15:00:00.000Z');

function crx3(zip: Uint8Array): Uint8Array {
  const header = new Uint8Array(4);
  const bytes = new Uint8Array(12 + header.length + zip.length);
  bytes.set([0x43, 0x72, 0x32, 0x34], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(4, 3, true);
  view.setUint32(8, header.length, true);
  bytes.set(header, 12);
  bytes.set(zip, 12 + header.length);
  return bytes;
}

const CRX = crx3(
  zipSync({
    'manifest.json': strToU8(
      JSON.stringify({ version: '6.58.0', permissions: ['storage', 'tabs'], host_permissions: ['https://a.example/*'] }),
    ),
  }),
);

const CRX_BODY = CRX as unknown as BodyInit;

async function track(id: string, lastCrawledAt: string | null = null): Promise<void> {
  await testEnv.DB.prepare('INSERT OR IGNORE INTO tracked (id, added_at, last_crawled_at) VALUES (?, ?, ?)')
    .bind(id, T0.toISOString(), lastCrawledAt)
    .run();
}

async function snapshotCount(id: string): Promise<number> {
  const row = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM snapshots WHERE id = ?').bind(id).first<{ n: number }>();
  return row?.n ?? 0;
}

async function signalKinds(id: string): Promise<string[]> {
  const result = await testEnv.DB.prepare('SELECT kind, data FROM signals WHERE id = ? ORDER BY detected_at ASC')
    .bind(id)
    .all<{ kind: string; data: string }>();
  return (result.results ?? []).map((row) => row.kind);
}

async function signalsOf(id: string, kind: string): Promise<Array<Record<string, unknown>>> {
  const result = await testEnv.DB.prepare('SELECT data FROM signals WHERE id = ? AND kind = ?')
    .bind(id, kind)
    .all<{ data: string }>();
  return (result.results ?? []).map((row) => JSON.parse(row.data) as Record<string, unknown>);
}

async function latestSnapshotOf(id: string): Promise<StoreSnapshot> {
  const row = await testEnv.DB.prepare('SELECT data FROM snapshots WHERE id = ? ORDER BY captured_at DESC LIMIT 1')
    .bind(id)
    .first<{ data: string }>();
  const { name: _name, ...snapshot } = JSON.parse(row!.data) as { name: string } & StoreSnapshot;
  return snapshot;
}

async function trackedRow(id: string): Promise<{ last_crawled_at: string | null; consecutive_not_found: number }> {
  const row = await testEnv.DB
    .prepare('SELECT last_crawled_at, consecutive_not_found FROM tracked WHERE id = ?')
    .bind(id)
    .first<{ last_crawled_at: string | null; consecutive_not_found: number }>();
  return row!;
}

function mockFetch(options: {
  listing?: () => Response;
  crx?: () => Response;
}): { fetchFn: typeof fetch; crxCalls: () => number; listingCalls: () => number } {
  const urls: string[] = [];
  const fetchFn = (async (url: unknown) => {
    const value = String(url);
    urls.push(value);
    if (value.startsWith('https://chromewebstore.google.com/detail/')) {
      return (options.listing ?? (() => new Response(verifiedFeaturedHtml, { status: 200 })))();
    }
    if (value.startsWith('https://clients2.google.com/')) {
      return (options.crx ?? (() => new Response(CRX_BODY, { status: 200 })))();
    }
    return new Response('', { status: 404 });
  }) as unknown as typeof fetch;
  return {
    fetchFn,
    crxCalls: () => urls.filter((u) => u.startsWith('https://clients2.google.com/')).length,
    listingCalls: () => urls.filter((u) => u.startsWith('https://chromewebstore.google.com/')).length,
  };
}

describe('crawlBatch', () => {
  it('inserts one snapshot and no signals on the first crawl', async () => {
    await track(ID);
    const { fetchFn } = mockFetch({});
    const stats = await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T0 });
    expect(stats).toEqual({ crawled: 1, ok: 1, notFound: 0, errors: 0 });
    expect(await snapshotCount(ID)).toBe(1);
    expect(await signalKinds(ID)).toEqual([]);
    const snapshot = await latestSnapshotOf(ID);
    expect(snapshot.listed).toBe(true);
    expect(snapshot.permissions).toEqual(['storage', 'tabs']);
    expect(snapshot.hostPermissions).toEqual(['https://a.example/*']);
    expect((await trackedRow(ID)).consecutive_not_found).toBe(0);
  });

  it('detects an owner change on the second crawl without refetching the CRX', async () => {
    await track(ID);
    const renamed = verifiedFeaturedHtml.replaceAll('ADBLOCK, INC.', 'New Owner LLC');
    const listingQueue = [new Response(verifiedFeaturedHtml, { status: 200 }), new Response(renamed, { status: 200 })];
    const { fetchFn, crxCalls } = mockFetch({
      listing: () => listingQueue.shift() ?? new Response(verifiedFeaturedHtml, { status: 200 }),
    });
    await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T0 });
    await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T1 });

    expect(crxCalls()).toBe(1);
    const kinds = await signalKinds(ID);
    expect(kinds).toEqual(['owner_changed']);
    const ownerSignals = await signalsOf(ID, 'owner_changed');
    expect(ownerSignals).toHaveLength(1);
    const ownerChanged = ownerSignals[0]!;
    expect((ownerChanged.from as { name: string }).name).toBe('ADBLOCK, INC.');
    expect((ownerChanged.to as { name: string }).name).toBe('New Owner LLC');
    expect(await snapshotCount(ID)).toBe(2);
  });

  it('needs two consecutive misses before removed_from_store, and a good crawl restores listed', async () => {
    await track(ID);
    const listingQueue: Response[] = [
      new Response(verifiedFeaturedHtml, { status: 200 }),
      new Response('', { status: 404 }),
      new Response(removedHtml, { status: 200 }),
      new Response(verifiedFeaturedHtml, { status: 200 }),
    ];
    const { fetchFn } = mockFetch({
      listing: () => listingQueue.shift() ?? new Response(verifiedFeaturedHtml, { status: 200 }),
    });

    await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T0 });
    expect(await snapshotCount(ID)).toBe(1);
    expect((await trackedRow(ID)).consecutive_not_found).toBe(0);

    // First miss (404): no new snapshot, no signal, count 1.
    await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T1 });
    expect(await snapshotCount(ID)).toBe(1);
    expect(await signalKinds(ID)).toEqual([]);
    expect((await trackedRow(ID)).consecutive_not_found).toBe(1);

    // Second miss (200 with the not-available page): removal.
    await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T2 });
    expect(await signalKinds(ID)).toEqual(['removed_from_store']);
    const removedSnapshot = await latestSnapshotOf(ID);
    expect(removedSnapshot.listed).toBe(false);
    expect((await trackedRow(ID)).consecutive_not_found).toBe(2);

    // A later good crawl restores listed with no new signal.
    await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T3 });
    expect(await signalKinds(ID)).toEqual(['removed_from_store']);
    const restored = await latestSnapshotOf(ID);
    expect(restored.listed).toBe(true);
    expect((await trackedRow(ID)).consecutive_not_found).toBe(0);
  });

  it('counts a 503 as an error, stores nothing, and still rotates the id', async () => {
    await track(ID);
    const { fetchFn } = mockFetch({ listing: () => new Response('busy', { status: 503 }) });
    const stats = await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T0 });
    expect(stats).toEqual({ crawled: 1, ok: 0, notFound: 0, errors: 1 });
    expect(await snapshotCount(ID)).toBe(0);
    expect(await signalKinds(ID)).toEqual([]);
    const row = await trackedRow(ID);
    expect(row.last_crawled_at).toBe(T0.toISOString());
    expect(row.consecutive_not_found).toBe(0);
  });

  it('keeps previous permissions when the CRX is too large', async () => {
    await track(ID);
    const updatedVersion = verifiedFeaturedHtml.replaceAll('6.58.0', '6.59.0');
    const listingQueue = [
      new Response(verifiedFeaturedHtml, { status: 200 }),
      new Response(updatedVersion, { status: 200 }),
    ];
    const crxQueue = [
      new Response(CRX_BODY, { status: 200 }),
      new Response(new Uint8Array(16) as unknown as BodyInit, { status: 200, headers: { 'content-length': '40000000' } }),
    ];
    const { fetchFn } = mockFetch({
      listing: () => listingQueue.shift() ?? new Response(verifiedFeaturedHtml, { status: 200 }),
      crx: () => crxQueue.shift() ?? new Response(CRX_BODY, { status: 200 }),
    });
    await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T0 });
    const first = await latestSnapshotOf(ID);
    await crawlBatch(testEnv as unknown as Env, { fetch: fetchFn, now: T1 });
    const second = await latestSnapshotOf(ID);
    expect(second.permissions).toEqual(first.permissions);
    expect(second.hostPermissions).toEqual(first.hostPermissions);
    expect(await signalsOf(ID, 'permissions_added')).toEqual([]);
  });

  it('nextBatch returns never-crawled ids first and respects the limit', async () => {
    const neverCrawled = 'b'.repeat(32);
    const oldest = 'c'.repeat(32);
    const newest = 'd'.repeat(32);
    await track(neverCrawled);
    await track(oldest, '2026-12-01T00:00:00.000Z');
    await track(newest, '2026-12-15T00:00:00.000Z');
    const batch = await nextBatch(testEnv.DB, 2);
    expect(batch).toEqual([neverCrawled, oldest]);
  });
});
