import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  HistoryFileSchema,
  parseVerifiedFeed,
  type Feed,
  type FeedEntry,
  type StoreSnapshot,
} from '@watchdog/core';

export type SiteData = {
  feed: Feed;
  history: Map<string, StoreSnapshot[]>;
};

export type LoadSiteDataOptions = {
  source: { kind: 'remote'; baseUrl: string } | { kind: 'fixture'; dir: string };
  publicKeys: string[];
  fetch: typeof fetch;
  eligibleOnly: (entry: FeedEntry, feed: Feed) => boolean;
};

/** History requests run concurrently; 16 matches the crawler's polite-but-batched style. */
const HISTORY_CONCURRENCY = 16;

type FeedFiles = { feed: Uint8Array; signature: string };

async function loadFeedFiles(opts: LoadSiteDataOptions): Promise<FeedFiles> {
  const { source } = opts;
  if (source.kind === 'fixture') {
    const feed = await readFile(path.join(source.dir, 'v1', 'feed.json'));
    const signature = await readFile(path.join(source.dir, 'v1', 'feed.json.sig'), 'utf8');
    return { feed: new Uint8Array(feed), signature };
  }
  const feedResponse = await opts.fetch(`${source.baseUrl}/v1/feed.json`);
  if (!feedResponse.ok) {
    throw new Error(`Failed to load feed: HTTP ${feedResponse.status}`);
  }
  const signatureResponse = await opts.fetch(`${source.baseUrl}/v1/feed.json.sig`);
  if (!signatureResponse.ok) {
    throw new Error(`Failed to load feed signature: HTTP ${signatureResponse.status}`);
  }
  return {
    feed: new Uint8Array(await feedResponse.arrayBuffer()),
    signature: await signatureResponse.text(),
  };
}

async function loadHistory(
  opts: LoadSiteDataOptions,
  id: string,
): Promise<StoreSnapshot[] | undefined> {
  const { source } = opts;
  let text: string;
  if (source.kind === 'fixture') {
    try {
      text = await readFile(path.join(source.dir, 'v1', 'history', `${id}.json`), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw error;
    }
  } else {
    const response = await opts.fetch(`${source.baseUrl}/v1/history/${id}.json`);
    if (response.status === 404) return undefined;
    if (!response.ok) {
      throw new Error(`Failed to load history for ${id}: HTTP ${response.status}`);
    }
    text = await response.text();
  }

  const parsed = HistoryFileSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    throw new Error(`Invalid history file for ${id}: ${parsed.error.issues[0]?.message ?? ''}`);
  }
  if (parsed.data.id !== id) {
    throw new Error(`History file for ${id} contains data for ${parsed.data.id}`);
  }
  return parsed.data.snapshots;
}

export async function loadSiteData(opts: LoadSiteDataOptions): Promise<SiteData> {
  const { feed, signature } = await loadFeedFiles(opts);
  const parsedFeed = await parseVerifiedFeed(feed, signature, opts.publicKeys);

  const eligible = parsedFeed.entries.filter((entry) => opts.eligibleOnly(entry, parsedFeed));
  const history = new Map<string, StoreSnapshot[]>();
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(HISTORY_CONCURRENCY, eligible.length) },
    async () => {
      while (cursor < eligible.length) {
        const entry = eligible[cursor];
        cursor += 1;
        if (!entry) break;
        const snapshots = await loadHistory(opts, entry.id);
        if (snapshots) history.set(entry.id, snapshots);
      }
    },
  );
  await Promise.all(workers);

  return { feed: parsedFeed, history };
}
