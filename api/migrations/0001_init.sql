-- ARYS database: people who joined the mailing list and vendor tent requests.

CREATE TABLE IF NOT EXISTS signups (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  contact     TEXT NOT NULL,                 -- phone or email
  interests   TEXT NOT NULL DEFAULT '[]',    -- JSON array of interest ids
  lang        TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'ar')),
  ip_hash     TEXT,                          -- salted hash, only for rate limiting
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_signups_created ON signups (created_at);
CREATE INDEX IF NOT EXISTS idx_signups_ip ON signups (ip_hash, created_at);

CREATE TABLE IF NOT EXISTS tent_requests (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  brand       TEXT,
  category    TEXT NOT NULL,                 -- food | sweets | crafts | fashion | kids | other
  event_slug  TEXT NOT NULL,
  tent_type   TEXT NOT NULL,                 -- mini | classic | corner | food
  lang        TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'ar')),
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'confirmed', 'declined')),
  ip_hash     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tents_created ON tent_requests (created_at);
CREATE INDEX IF NOT EXISTS idx_tents_event ON tent_requests (event_slug, status);
CREATE INDEX IF NOT EXISTS idx_tents_ip ON tent_requests (ip_hash, created_at);
