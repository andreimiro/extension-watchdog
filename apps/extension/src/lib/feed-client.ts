import { parseVerifiedFeed, type Feed } from '@watchdog/core';
import { feedCacheItem, type FeedCache } from './storage';

export type FeedState = {
  status: 'ok' | 'stale' | 'unavailable';
  feed: Feed | null;
  generatedAt: string | null;
  error: string | null;
};

const REFRESH_AFTER_MS = 12 * 60 * 60 * 1000;
const STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
export const DEFAULT_FETCH_TIMEOUT_MS = 30_000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function fromCache(cache: FeedCache, now: Date, error: string | null): FeedState {
  if (!cache) return { status: 'unavailable', feed: null, generatedAt: null, error };
  const generatedAt = cache.feed.generatedAt;
  const stale = now.getTime() - Date.parse(generatedAt) > STALE_AFTER_MS;
  return { status: stale ? 'stale' : 'ok', feed: cache.feed, generatedAt, error };
}

/** Rebuilds the UI view of a cached feed without touching the network. */
export function cachedFeedState(cache: FeedCache, now: Date): FeedState {
  return fromCache(cache, now, null);
}

async function download(opts: {
  fetch: typeof fetch;
  baseUrl: string;
  publicKeys: string[];
  timeoutMs: number;
}): Promise<Feed> {
  // A stalled response must not hang the whole scan, so both requests are bounded.
  const signal = AbortSignal.timeout(opts.timeoutMs);
  const [feedResponse, signatureResponse] = await Promise.all([
    opts.fetch(`${opts.baseUrl}/v1/feed.json`, { signal }),
    opts.fetch(`${opts.baseUrl}/v1/feed.json.sig`, { signal }),
  ]);
  if (!feedResponse.ok) throw new Error(`Feed download failed (${feedResponse.status})`);
  if (!signatureResponse.ok) {
    throw new Error(`Feed signature download failed (${signatureResponse.status})`);
  }
  const bytes = new Uint8Array(await feedResponse.arrayBuffer());
  const signature = (await signatureResponse.text()).trim();
  return parseVerifiedFeed(bytes, signature, opts.publicKeys);
}

export async function loadFeed(opts: {
  fetch: typeof fetch;
  baseUrl: string;
  publicKeys: string[];
  now: Date;
  fetchTimeoutMs?: number;
}): Promise<FeedState> {
  const cache = await feedCacheItem.getValue();
  if (cache && opts.now.getTime() - Date.parse(cache.fetchedAt) < REFRESH_AFTER_MS) {
    return fromCache(cache, opts.now, null);
  }
  try {
    const feed = await download({
      fetch: opts.fetch,
      baseUrl: opts.baseUrl,
      publicKeys: opts.publicKeys,
      timeoutMs: opts.fetchTimeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS,
    });
    // Validate before replacing the cache so a bad download never loses the last good feed.
    await feedCacheItem.setValue({ feed, fetchedAt: opts.now.toISOString() });
    return fromCache({ feed, fetchedAt: opts.now.toISOString() }, opts.now, null);
  } catch (error) {
    return fromCache(cache, opts.now, errorMessage(error));
  }
}
