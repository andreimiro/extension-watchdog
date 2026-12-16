import {
  FEED_SCHEMA_VERSION,
  signFeed,
  type Feed,
  type FeedEntry,
  type FeedSignal,
  type HistoryFile,
  type Incident,
  type StoreSnapshot,
} from '@watchdog/core';
import { websiteHost, normalizePublisherName } from './signals';
import type { Env } from './env';

const DAY_MS = 24 * 60 * 60 * 1000;
const SIGNAL_WINDOW_DAYS = 180;
const HISTORY_WINDOW_DAYS = 365;
const SNAPSHOT_RETENTION_DAYS = 400;

const HTTP_METADATA: R2HTTPMetadata = {
  contentType: 'application/json',
  cacheControl: 'public, max-age=3600',
};

const encode = (value: string): Uint8Array => new TextEncoder().encode(value);

export async function buildFeed(db: D1Database, now: Date): Promise<Feed> {
  const signalCutoff = new Date(now.getTime() - SIGNAL_WINDOW_DAYS * DAY_MS).toISOString();
  const snapshotRows = await db
    .prepare(
      `SELECT id, captured_at, data FROM (
         SELECT id, captured_at, data,
                ROW_NUMBER() OVER (PARTITION BY id ORDER BY captured_at DESC) AS rn
         FROM snapshots
       ) WHERE rn = 1 ORDER BY id`,
    )
    .all<{ id: string; captured_at: string; data: string }>();
  const signalRows = await db
    .prepare('SELECT id, data FROM signals WHERE detected_at >= ? ORDER BY detected_at ASC')
    .bind(signalCutoff)
    .all<{ id: string; data: string }>();
  const incidentRows = await db.prepare('SELECT data FROM incidents').all<{ data: string }>();

  const latestByName = new Map<string, { name: string; snapshot: StoreSnapshot }>();
  for (const row of snapshotRows.results ?? []) {
    const { name, ...snapshot } = JSON.parse(row.data) as { name: string } & StoreSnapshot;
    latestByName.set(row.id, { name, snapshot });
  }
  const signalsById = new Map<string, FeedSignal[]>();
  for (const row of signalRows.results ?? []) {
    const list = signalsById.get(row.id) ?? [];
    list.push(JSON.parse(row.data) as FeedSignal);
    signalsById.set(row.id, list);
  }

  const entries: FeedEntry[] = [...latestByName.entries()].map(([id, { name, snapshot }]) => ({
    id,
    name,
    latest: snapshot,
    signals: signalsById.get(id) ?? [],
  }));
  const incidents = (incidentRows.results ?? []).map((row) => JSON.parse(row.data) as Incident);
  return {
    schemaVersion: FEED_SCHEMA_VERSION,
    generatedAt: now.toISOString(),
    entries,
    incidents,
  };
}

function historyKey(snapshot: StoreSnapshot): string {
  return JSON.stringify({
    version: snapshot.version,
    publisher: {
      name: normalizePublisherName(snapshot.publisher.name),
      website: snapshot.publisher.website === null ? null : websiteHost(snapshot.publisher.website),
      email: snapshot.publisher.email === null ? null : snapshot.publisher.email.toLowerCase(),
      verified: snapshot.publisher.verified,
    },
    listed: snapshot.listed,
    featured: snapshot.featured,
    permissions: snapshot.permissions,
    hostPermissions: snapshot.hostPermissions,
  });
}

/** Keeps the first snapshot of each run of effectively identical snapshots. */
export function compressHistory(snapshots: StoreSnapshot[]): StoreSnapshot[] {
  const out: StoreSnapshot[] = [];
  let lastKey: string | null = null;
  for (const snapshot of snapshots) {
    const key = historyKey(snapshot);
    if (key !== lastKey) out.push(snapshot);
    lastKey = key;
  }
  return out;
}

export async function publish(
  env: Env,
  deps: { fetch: typeof fetch; now: Date },
): Promise<{ entries: number; histories: number }> {
  const now = deps.now;
  const nowIso = now.toISOString();

  const feed = await buildFeed(env.DB, now);
  const bytes = encode(JSON.stringify(feed));
  const signature = await signFeed(bytes, env.FEED_PRIVATE_KEY);
  await env.FEED.put('v1/feed.json', bytes, { httpMetadata: HTTP_METADATA });
  await env.FEED.put(
    'v1/feed.json.sig',
    signature,
    { httpMetadata: { ...HTTP_METADATA, contentType: 'text/plain' } },
  );

  const metaRow = await env.DB.prepare("SELECT value FROM meta WHERE key = 'last_published_at'").first<{
    value: string;
  }>();
  const lastPublishedAt = metaRow?.value ?? null;
  const idsResult = lastPublishedAt
    ? await env.DB.prepare('SELECT DISTINCT id FROM snapshots WHERE captured_at > ?').bind(lastPublishedAt).all<{ id: string }>()
    : await env.DB.prepare('SELECT DISTINCT id FROM snapshots').all<{ id: string }>();

  const historyCutoff = new Date(now.getTime() - HISTORY_WINDOW_DAYS * DAY_MS).toISOString();
  let histories = 0;
  for (const { id } of idsResult.results ?? []) {
    const rows = await env.DB
      .prepare('SELECT data FROM snapshots WHERE id = ? AND captured_at >= ? ORDER BY captured_at ASC')
      .bind(id, historyCutoff)
      .all<{ data: string }>();
    const snapshots = (rows.results ?? []).map((row) => {
      const { name: _name, ...snapshot } = JSON.parse(row.data) as { name: string } & StoreSnapshot;
      return snapshot;
    });
    const history: HistoryFile = { id, snapshots: compressHistory(snapshots) };
    await env.FEED.put(`v1/history/${id}.json`, encode(JSON.stringify(history)), { httpMetadata: HTTP_METADATA });
    histories++;
  }

  await env.DB.prepare(
    "INSERT INTO meta (key, value) VALUES ('last_published_at', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  )
    .bind(nowIso)
    .run();

  const pruneBefore = new Date(now.getTime() - SNAPSHOT_RETENTION_DAYS * DAY_MS).toISOString();
  await env.DB.prepare('DELETE FROM snapshots WHERE captured_at < ?').bind(pruneBefore).run();

  if (env.PAGES_DEPLOY_HOOK) {
    try {
      await deps.fetch(env.PAGES_DEPLOY_HOOK, { method: 'POST' });
    } catch {
      // A failing deploy hook must not fail the publish.
    }
  }
  return { entries: feed.entries.length, histories };
}
