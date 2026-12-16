CREATE TABLE tracked (
  id TEXT PRIMARY KEY,
  added_at TEXT NOT NULL,
  last_crawled_at TEXT,
  consecutive_not_found INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX tracked_last_crawled ON tracked(last_crawled_at);

CREATE TABLE snapshots (
  id TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (id, captured_at)
);

CREATE TABLE signals (
  id TEXT NOT NULL,
  detected_at TEXT NOT NULL,
  kind TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX signals_id_detected ON signals(id, detected_at);

CREATE TABLE incidents (
  id TEXT PRIMARY KEY,
  published_at TEXT NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
