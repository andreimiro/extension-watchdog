import type { FeedSignal, StoreSnapshot } from '@watchdog/core';

/** A snapshots row: the stored JSON is a StoreSnapshot plus `name`. */
export type SnapshotRow = {
  id: string;
  capturedAt: string;
  name: string;
  snapshot: StoreSnapshot;
};

interface SnapshotDbRow {
  id: string;
  captured_at: string;
  data: string;
}

function toRow(row: SnapshotDbRow): SnapshotRow {
  const { name, ...snapshot } = JSON.parse(row.data) as { name: string } & StoreSnapshot;
  return { id: row.id, capturedAt: row.captured_at, name, snapshot };
}

/** Never-crawled ids first, then the oldest `last_crawled_at`. */
export async function nextBatch(db: D1Database, n: number): Promise<string[]> {
  const result = await db
    .prepare('SELECT id FROM tracked ORDER BY last_crawled_at IS NULL DESC, last_crawled_at ASC LIMIT ?')
    .bind(n)
    .all<{ id: string }>();
  return (result.results ?? []).map((row) => row.id);
}

export async function trackedNotFoundCount(db: D1Database, id: string): Promise<number> {
  const row = await db
    .prepare('SELECT consecutive_not_found AS count FROM tracked WHERE id = ?')
    .bind(id)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

export async function latestSnapshot(db: D1Database, id: string): Promise<SnapshotRow | null> {
  const row = await db
    .prepare('SELECT id, captured_at, data FROM snapshots WHERE id = ? ORDER BY captured_at DESC LIMIT 1')
    .bind(id)
    .first<SnapshotDbRow>();
  return row ? toRow(row) : null;
}

/** Latest snapshot captured at or before `at`, else the oldest snapshot. */
export async function snapshotNear(db: D1Database, id: string, at: Date): Promise<SnapshotRow | null> {
  const before = await db
    .prepare(
      'SELECT id, captured_at, data FROM snapshots WHERE id = ? AND captured_at <= ? ORDER BY captured_at DESC LIMIT 1',
    )
    .bind(id, at.toISOString())
    .first<SnapshotDbRow>();
  if (before) return toRow(before);
  const oldest = await db
    .prepare('SELECT id, captured_at, data FROM snapshots WHERE id = ? ORDER BY captured_at ASC LIMIT 1')
    .bind(id)
    .first<SnapshotDbRow>();
  return oldest ? toRow(oldest) : null;
}

export async function lastSignalAt(db: D1Database, id: string, kind: string): Promise<string | null> {
  const row = await db
    .prepare('SELECT detected_at FROM signals WHERE id = ? AND kind = ? ORDER BY detected_at DESC LIMIT 1')
    .bind(id, kind)
    .first<{ detected_at: string }>();
  return row?.detected_at ?? null;
}

export async function insertSnapshot(
  db: D1Database,
  id: string,
  capturedAt: string,
  name: string,
  snapshot: StoreSnapshot,
): Promise<void> {
  const data = JSON.stringify({ ...snapshot, name });
  await db.prepare('INSERT INTO snapshots (id, captured_at, data) VALUES (?, ?, ?)').bind(id, capturedAt, data).run();
}

export async function insertSignals(db: D1Database, id: string, signals: FeedSignal[]): Promise<void> {
  if (signals.length === 0) return;
  const statement = db.prepare('INSERT INTO signals (id, detected_at, kind, data) VALUES (?, ?, ?, ?)');
  const statements = signals.map((signal) =>
    statement.bind(id, signal.detectedAt, signal.kind, JSON.stringify(signal)),
  );
  await db.batch(statements);
}

export async function markCrawled(
  db: D1Database,
  id: string,
  at: string,
  consecutiveNotFound: number,
): Promise<void> {
  await db
    .prepare('UPDATE tracked SET last_crawled_at = ?, consecutive_not_found = ? WHERE id = ?')
    .bind(at, consecutiveNotFound, id)
    .run();
}
