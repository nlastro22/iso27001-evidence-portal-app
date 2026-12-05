CREATE TABLE IF NOT EXISTS roles (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role_id       INTEGER NOT NULL REFERENCES roles(id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cadence_policies (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  name  TEXT NOT NULL,
  days  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS requirements (
  id                 TEXT PRIMARY KEY,
  type               TEXT NOT NULL CHECK (type IN ('clause', 'control')),
  theme              TEXT CHECK (theme IN ('organizational', 'people', 'physical', 'technological')),
  title              TEXT NOT NULL,
  summary            TEXT,
  parent_id          TEXT REFERENCES requirements(id),
  cadence_policy_id  INTEGER REFERENCES cadence_policies(id),
  sort_order         INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS evidence (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  type             TEXT NOT NULL CHECK (type IN ('document', 'screenshot', 'config', 'link', 'attestation')),
  title            TEXT NOT NULL,
  description      TEXT,
  file_path        TEXT,
  file_name        TEXT,
  mime_type        TEXT,
  sha256           TEXT,
  url              TEXT,
  config_text      TEXT,
  owner            TEXT,
  collected_at     TEXT NOT NULL DEFAULT (date('now')),
  last_reviewed_at TEXT,
  next_review_at   TEXT,
  created_by       INTEGER REFERENCES users(id),
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS evidence_requirements (
  evidence_id     INTEGER NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
  requirement_id  TEXT NOT NULL REFERENCES requirements(id),
  PRIMARY KEY (evidence_id, requirement_id)
);

CREATE TABLE IF NOT EXISTS suggestions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  requirement_id  TEXT NOT NULL REFERENCES requirements(id),
  text            TEXT NOT NULL
);