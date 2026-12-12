-- Festivals become fully configurable: a colour theme, more details, which tent
-- types they offer (with capacity and price), extra services (electricity, ...),
-- and a site-wide pricing switch. Tent requests keep a snapshot of what was
-- asked for and the quoted price.

/* ---------- site settings ---------- */
CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO settings (key, value) VALUES ('pricing_enabled', '1'), ('currency', 'USD');

/* ---------- tent types (catalog) ---------- */
CREATE TABLE tent_types (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  key             TEXT NOT NULL UNIQUE,              -- stable id, e.g. 'classic'
  name_en         TEXT NOT NULL,
  name_ar         TEXT NOT NULL,
  description_en  TEXT NOT NULL DEFAULT '',
  description_ar  TEXT NOT NULL DEFAULT '',
  width_m         REAL,                              -- size in metres (optional)
  depth_m         REAL,
  price           INTEGER,                           -- minor units (cents); NULL = price on request
  price_unit      TEXT NOT NULL DEFAULT 'event' CHECK (price_unit IN ('event', 'day')),
  color           TEXT NOT NULL DEFAULT '#ffc83d',   -- colour of the tent drawing
  active          INTEGER NOT NULL DEFAULT 1,
  sort            INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
-- the four tents the site offered so far; prices stay empty until ARYS sets them
INSERT INTO tent_types (key, name_en, name_ar, description_en, description_ar, width_m, depth_m, color, sort) VALUES
  ('mini',    'Mini stall',   'كشك صغير',    'Perfect for small crafts & first-timers',   'مثالي للحِرف الصغيرة وأول مشاركة', 2, 2, '#ff3c8e', 1),
  ('classic', 'Classic tent', 'خيمة كلاسيك', 'Our most popular — room to shine',           'الأكثر طلبًا — مساحة لتلمع',        3, 3, '#ffc83d', 2),
  ('corner',  'Corner tent',  'خيمة زاوية',  'Two open sides, double the foot traffic',    'جهتين مفتوحين، ضعف الزوار',         3, 3, '#1fd1a1', 3),
  ('food',    'Food spot',    'ركن الطعام',  'Power & water access for kitchens',          'كهربا ومَي للمطابخ',                 3, 4, '#7c4dff', 4);

/* ---------- extra services (catalog) ---------- */
CREATE TABLE services (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  key             TEXT NOT NULL UNIQUE,
  name_en         TEXT NOT NULL,
  name_ar         TEXT NOT NULL,
  description_en  TEXT NOT NULL DEFAULT '',
  description_ar  TEXT NOT NULL DEFAULT '',
  price           INTEGER,                           -- minor units; NULL = on request
  price_unit      TEXT NOT NULL DEFAULT 'event' CHECK (price_unit IN ('event', 'day')),
  max_qty         INTEGER NOT NULL DEFAULT 1 CHECK (max_qty BETWEEN 1 AND 20),
  tent_types      TEXT NOT NULL DEFAULT '[]',        -- JSON list of tent type keys; [] = every type
  active          INTEGER NOT NULL DEFAULT 1,
  sort            INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
-- what the food spot already promised (power & water); admins add more
INSERT INTO services (key, name_en, name_ar, description_en, description_ar, tent_types, sort) VALUES
  ('electricity', 'Electricity', 'كهرباء', 'A power point at your tent', 'نقطة كهربا عند خيمتك', '[]', 1),
  ('water',       'Water access', 'مياه',   'Running water nearby, for kitchens', 'مي قريبة، للمطابخ', '["food"]', 2);

/* ---------- what each festival offers ---------- */
CREATE TABLE event_tent_types (
  event_id      INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  tent_type_id  INTEGER NOT NULL REFERENCES tent_types (id) ON DELETE CASCADE,
  capacity      INTEGER CHECK (capacity IS NULL OR capacity >= 0),  -- NULL = no limit
  price         INTEGER,                                            -- NULL = the tent type's price
  PRIMARY KEY (event_id, tent_type_id)
);
CREATE TABLE event_services (
  event_id    INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  service_id  INTEGER NOT NULL REFERENCES services (id) ON DELETE CASCADE,
  price       INTEGER,                                              -- NULL = the service's price
  PRIMARY KEY (event_id, service_id)
);
-- existing festivals keep offering every tent and service, with no limit
INSERT INTO event_tent_types (event_id, tent_type_id) SELECT e.id, t.id FROM events e, tent_types t;
INSERT INTO event_services (event_id, service_id) SELECT e.id, s.id FROM events e, services s;

/* ---------- festival theme and details ---------- */
ALTER TABLE events ADD COLUMN theme TEXT NOT NULL DEFAULT '{}';          -- JSON: colours, gradient, pattern, artwork
ALTER TABLE events ADD COLUMN entry_en TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN entry_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN amenities TEXT NOT NULL DEFAULT '[]';      -- JSON list of amenity ids
ALTER TABLE events ADD COLUMN program TEXT NOT NULL DEFAULT '[]';        -- JSON [{when:{en,ar}, title:{en,ar}}]
ALTER TABLE events ADD COLUMN vendor_info_en TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN vendor_info_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN link_url TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN contact_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN show_prices INTEGER NOT NULL DEFAULT 1;
ALTER TABLE events ADD COLUMN requests_close_at TEXT;                    -- ISO time; NULL = until it ends

UPDATE events SET theme = CASE season
  WHEN 'christmas' THEN '{"preset":"christmas","from":"#e8344e","to":"#ff6b5a","accent":"#ffc83d","angle":135,"pattern":"dots","art":"tree"}'
  WHEN 'ramadan'   THEN '{"preset":"ramadan","from":"#211a5c","to":"#4a2d8f","accent":"#f7b733","angle":160,"pattern":"dots","art":"lantern"}'
  WHEN 'spring'    THEN '{"preset":"spring","from":"#ff8fc2","to":"#ffb38a","accent":"#a8e94f","angle":135,"pattern":"dots","art":"flower"}'
  ELSE                  '{"preset":"summer","from":"#ffb21a","to":"#ff7a1a","accent":"#22a7ff","angle":135,"pattern":"dots","art":"sun"}'
END;

/* ---------- tent requests: what was asked for, and the quote ---------- */
ALTER TABLE tent_requests ADD COLUMN tent_type_id INTEGER REFERENCES tent_types (id) ON DELETE SET NULL;
ALTER TABLE tent_requests ADD COLUMN services TEXT NOT NULL DEFAULT '[]';  -- JSON snapshot [{key,name,qty,price,unit}]
ALTER TABLE tent_requests ADD COLUMN vendor_note TEXT;                      -- the vendor's special requests
ALTER TABLE tent_requests ADD COLUMN quote_total INTEGER;                   -- minor units; NULL = not priced
ALTER TABLE tent_requests ADD COLUMN quote_partial INTEGER NOT NULL DEFAULT 0; -- some items priced on request
ALTER TABLE tent_requests ADD COLUMN currency TEXT;
ALTER TABLE tent_requests ADD COLUMN days INTEGER;
UPDATE tent_requests SET tent_type_id = (SELECT id FROM tent_types WHERE key = tent_requests.tent_type);
CREATE INDEX idx_tents_capacity ON tent_requests (event_slug, tent_type_id, status);
