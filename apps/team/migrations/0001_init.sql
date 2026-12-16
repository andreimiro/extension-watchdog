-- Watchdog team plan schema.

CREATE TABLE teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  seat_limit INTEGER NOT NULL DEFAULT 3,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT
);

CREATE TABLE admins (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE magic_links (
  token_hash TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE enrollment_tokens (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  label TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  enrolled_at TEXT NOT NULL,
  last_seen_at TEXT,
  removed_at TEXT
);

CREATE TABLE device_items (
  device_id TEXT NOT NULL,
  extension_id TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (device_id, extension_id)
);

CREATE TABLE device_findings (
  device_id TEXT NOT NULL,
  key TEXT NOT NULL,
  extension_id TEXT NOT NULL,
  severity TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (device_id, key)
);

CREATE TABLE alert_channels (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('email','slack')),
  target TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE alerts_sent (
  team_id TEXT NOT NULL,
  finding_key TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (team_id, finding_key)
);

CREATE TABLE stripe_events (
  id TEXT PRIMARY KEY,
  processed_at TEXT NOT NULL
);
