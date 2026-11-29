-- Outliers Club Tracker — Production PostgreSQL Schema (Supabase)
-- Run in Supabase SQL Editor or via `supabase db push`.

CREATE TABLE IF NOT EXISTS cohorts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  start TEXT NOT NULL,
  pause INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cohort_unlocks (
  cohort TEXT NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL,
  PRIMARY KEY (cohort, day_number)
);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  subject TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  name TEXT NOT NULL,
  alias TEXT NOT NULL,
  cohort TEXT REFERENCES cohorts(id),
  status TEXT NOT NULL,
  joined TEXT NOT NULL,
  expiry TEXT,
  opted INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  contact TEXT,
  flagged INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS people_cohort ON people (cohort);

CREATE TABLE IF NOT EXISTS task_edits (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS completions (
  person TEXT NOT NULL REFERENCES people(id),
  task TEXT NOT NULL,
  day TEXT NOT NULL,
  ontime INTEGER NOT NULL,
  PRIMARY KEY (person, task)
);

CREATE INDEX IF NOT EXISTS completions_person ON completions (person);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  cohort TEXT NOT NULL REFERENCES cohorts(id),
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  location TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS events_cohort_date ON events (cohort, date, time);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  person TEXT NOT NULL REFERENCES people(id),
  amount INTEGER NOT NULL,
  category TEXT NOT NULL,
  date TEXT NOT NULL,
  reference TEXT NOT NULL,
  method TEXT NOT NULL,
  status TEXT NOT NULL,
  refund_of TEXT REFERENCES payments(id),
  external_id TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS payments_reference_active_unique
  ON payments (reference)
  WHERE status != 'Rejected';

CREATE UNIQUE INDEX IF NOT EXISTS payments_external_id_unique
  ON payments (external_id)
  WHERE external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS payments_person ON payments (person);
CREATE INDEX IF NOT EXISTS payments_date ON payments (date);

CREATE TABLE IF NOT EXISTS audit (
  id SERIAL PRIMARY KEY,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  version INTEGER NOT NULL,
  scope TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS resource_revision ON audit (resource, version);
CREATE INDEX IF NOT EXISTS audit_scope_id ON audit (scope, id);
CREATE INDEX IF NOT EXISTS audit_actor_scope ON audit (actor, scope);

CREATE TABLE IF NOT EXISTS membership_changes (
  id SERIAL PRIMARY KEY,
  person TEXT NOT NULL REFERENCES people(id),
  day TEXT NOT NULL,
  status TEXT NOT NULL,
  expiry TEXT,
  enabled INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS member_timeline ON membership_changes (person, day);
