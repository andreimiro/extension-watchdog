import type { FeedSignal, StoreSnapshot } from '@watchdog/core';
import type { Env } from './env';
import { extractManifest, type ManifestInfo } from './crx';
import { fetchCrx, fetchListing } from './fetchers';
import { latestSnapshot, lastSignalAt, insertSignals, insertSnapshot, markCrawled, nextBatch, snapshotNear, trackedNotFoundCount } from './db';
import { detectSignals } from './signals';
import { parseListing } from './listing';

export type CrawlStats = { crawled: number; ok: number; notFound: number; errors: number };

const RATING_BASELINE_DAYS = 30;
const CRX_CONCURRENCY = 4;

const DAY_MS = 24 * 60 * 60 * 1000;

export async function crawlBatch(
  env: Env,
  deps: { fetch: typeof fetch; now: Date },
  batchSize = 100,
): Promise<CrawlStats> {
  const ids = await nextBatch(env.DB, batchSize);
  const stats: CrawlStats = { crawled: 0, ok: 0, notFound: 0, errors: 0 };
  let index = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const current = index++;
      if (current >= ids.length) return;
      await crawlOne(env, ids[current]!, deps, stats);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CRX_CONCURRENCY, ids.length) }, worker));
  return stats;
}

async function crawlOne(env: Env, id: string, deps: { fetch: typeof fetch; now: Date }, stats: CrawlStats): Promise<void> {
  const now = deps.now;
  const nowIso = now.toISOString();
  stats.crawled++;

  const prevCount = await trackedNotFoundCount(env.DB, id);
  const listing = await fetchListing(id, env, deps.fetch);

  if (listing.status === 'error') {
    // No snapshot, no signal, but last_crawled_at moves so the id rotates to
    // the back of the queue and one bad id cannot block the batch.
    stats.errors++;
    await markCrawled(env.DB, id, nowIso, prevCount);
    return;
  }
  if (listing.status === 'not_found') {
    await handleMissing(env, id, now, prevCount, stats);
    return;
  }
  const parsed = parseListing(listing.html);
  if (parsed.notAvailable) {
    // The store answers 200 with an "item not available" page: same as 404.
    await handleMissing(env, id, now, prevCount, stats);
    return;
  }
  if (parsed.name === null || parsed.publisher === null) {
    stats.errors++;
    await markCrawled(env.DB, id, nowIso, prevCount);
    return;
  }

  const latest = await latestSnapshot(env.DB, id);
  const prev = latest?.snapshot ?? null;
  const versionChanged = prev === null || parsed.version === null || parsed.version !== prev.version;

  // On any CRX failure keep the previous permissions (empty when none).
  let permissions = prev?.permissions ?? [];
  let hostPermissions = prev?.hostPermissions ?? [];
  let manifest: ManifestInfo | null = null;
  if (versionChanged) {
    const crx = await fetchCrx(id, env, deps.fetch);
    if (crx.status === 'ok') {
      try {
        manifest = extractManifest(crx.bytes);
        permissions = manifest.permissions;
        hostPermissions = manifest.hostPermissions;
      } catch {
        // Corrupt CRX: keep previous permissions.
      }
    }
  }

  const snapshot: StoreSnapshot = {
    capturedAt: nowIso,
    version: parsed.version ?? manifest?.version ?? prev?.version ?? null,
    publisher: parsed.publisher,
    users: parsed.users,
    rating: parsed.rating,
    ratingCount: parsed.ratingCount,
    featured: parsed.featured,
    permissions,
    hostPermissions,
    listed: true,
  };

  const baseline = await snapshotNear(env.DB, id, new Date(now.getTime() - RATING_BASELINE_DAYS * DAY_MS));
  const lastRatingDropAt = await lastSignalAt(env.DB, id, 'rating_drop');
  const signals = detectSignals(prev, snapshot, {
    ratingBaseline: baseline?.snapshot ?? null,
    lastRatingDropAt,
    now,
  });

  await insertSnapshot(env.DB, id, nowIso, parsed.name, snapshot);
  await insertSignals(env.DB, id, signals);
  await markCrawled(env.DB, id, nowIso, 0);
  stats.ok++;
}

async function handleMissing(env: Env, id: string, now: Date, prevCount: number, stats: CrawlStats): Promise<void> {
  const nowIso = now.toISOString();
  const count = prevCount + 1;
  stats.notFound++;
  // Removal needs two consecutive misses, and only fires once: the copied
  // snapshot is stored with listed false, so a later miss finds nothing listed.
  if (count === 2) {
    const latest = await latestSnapshot(env.DB, id);
    if (latest && latest.snapshot.listed) {
      const removed: StoreSnapshot = { ...latest.snapshot, capturedAt: nowIso, listed: false };
      await insertSnapshot(env.DB, id, nowIso, latest.name, removed);
      const signal: FeedSignal = { kind: 'removed_from_store', detectedAt: nowIso };
      await insertSignals(env.DB, id, [signal]);
    }
  }
  await markCrawled(env.DB, id, nowIso, count);
}
