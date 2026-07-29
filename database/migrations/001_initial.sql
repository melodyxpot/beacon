-- Beacon SQLite schema v1
-- Observe-only security monitoring database

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS processes (
  id TEXT PRIMARY KEY,
  pid INTEGER NOT NULL,
  name TEXT NOT NULL,
  path TEXT,
  hash TEXT,
  publisher TEXT,
  signed INTEGER NOT NULL DEFAULT 0,
  parent_pid INTEGER,
  parent_name TEXT,
  cpu REAL NOT NULL DEFAULT 0,
  memory_mb REAL NOT NULL DEFAULT 0,
  risk_score INTEGER NOT NULL DEFAULT 0,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  details TEXT
);

CREATE INDEX IF NOT EXISTS idx_processes_name ON processes(name);
CREATE INDEX IF NOT EXISTS idx_processes_risk ON processes(risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_processes_path ON processes(path);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  process_name TEXT,
  process_path TEXT,
  risk_contribution INTEGER NOT NULL DEFAULT 0,
  metadata TEXT NOT NULL DEFAULT '{}',
  timestamp TEXT NOT NULL,
  acknowledged INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_events_category ON events(category);
CREATE INDEX IF NOT EXISTS idx_events_severity ON events(severity);

CREATE TABLE IF NOT EXISTS network_activity (
  id TEXT PRIMARY KEY,
  process_name TEXT NOT NULL,
  process_path TEXT,
  pid INTEGER,
  destination TEXT NOT NULL,
  port INTEGER NOT NULL,
  protocol TEXT NOT NULL DEFAULT 'TCP',
  frequency INTEGER NOT NULL DEFAULT 1,
  bytes_sent INTEGER NOT NULL DEFAULT 0,
  bytes_received INTEGER NOT NULL DEFAULT 0,
  risk_score INTEGER NOT NULL DEFAULT 0,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_network_dest ON network_activity(destination);
CREATE INDEX IF NOT EXISTS idx_network_risk ON network_activity(risk_score DESC);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  event_id TEXT,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0,
  timestamp TEXT NOT NULL,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_alerts_read ON alerts(read);
CREATE INDEX IF NOT EXISTS idx_alerts_timestamp ON alerts(timestamp DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS risk_history (
  id TEXT PRIMARY KEY,
  score INTEGER NOT NULL,
  level TEXT NOT NULL,
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_risk_history_ts ON risk_history(timestamp DESC);

CREATE TABLE IF NOT EXISTS startup_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  location TEXT NOT NULL,
  type TEXT NOT NULL,
  publisher TEXT,
  signed INTEGER NOT NULL DEFAULT 0,
  risk_score INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  details TEXT,
  scanned_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_startup_risk ON startup_items(risk_score DESC);

CREATE TABLE IF NOT EXISTS detection_counters (
  id TEXT PRIMARY KEY,
  process_name TEXT NOT NULL,
  detection_type TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  window_start TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_detection_unique
  ON detection_counters(process_name, detection_type);
