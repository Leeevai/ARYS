-- ARYS v2: one users table for members and admins (with permission flags),
-- login sessions and codes, events stored in the database (photos live in KV),
-- and an audit log of admin actions.

-- ---------- users ----------
CREATE TABLE users (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  email               TEXT UNIQUE COLLATE NOCASE,     -- lower-cased; NULL for phone-only members
  phone               TEXT,
  name                TEXT NOT NULL,
  password_hash       TEXT,                           -- NULL = no password (email-code login only)
  is_admin            INTEGER NOT NULL DEFAULT 0,      -- can open the admin area
  can_manage_events   INTEGER NOT NULL DEFAULT 0,
  can_manage_tents    INTEGER NOT NULL DEFAULT 0,
  can_view_members    INTEGER NOT NULL DEFAULT 0,
  can_manage_admins   INTEGER NOT NULL DEFAULT 0,
  disabled            INTEGER NOT NULL DEFAULT 0,
  interests           TEXT NOT NULL DEFAULT '[]',
  lang                TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'ar')),
  source              TEXT NOT NULL DEFAULT 'join',    -- join | register | admin
  ip_hash             TEXT,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at       TEXT,
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE INDEX idx_users_admin ON users (is_admin);
CREATE INDEX idx_users_created ON users (created_at);
CREATE INDEX idx_users_ip ON users (ip_hash, created_at);

-- people who joined before accounts existed become members
INSERT OR IGNORE INTO users (email, phone, name, interests, lang, ip_hash, created_at)
SELECT CASE WHEN instr(contact, '@') > 0 THEN lower(contact) END,
       CASE WHEN instr(contact, '@') = 0 THEN contact END,
       name, interests, lang, ip_hash, created_at
FROM signups;
DROP TABLE signups;

-- ---------- sessions & login ----------
CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,                      -- SHA-256 of the cookie token
  user_id      INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at   TEXT NOT NULL,
  user_agent   TEXT,
  ip_hash      TEXT
);
CREATE INDEX idx_sessions_user ON sessions (user_id);

CREATE TABLE login_codes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL COLLATE NOCASE,
  code_hash   TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  used        INTEGER NOT NULL DEFAULT 0,
  expires_at  TEXT NOT NULL,
  ip_hash     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_codes_email ON login_codes (email, created_at);

CREATE TABLE login_attempts (
  ip_hash     TEXT NOT NULL,
  email       TEXT NOT NULL COLLATE NOCASE,
  ok          INTEGER NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_attempts ON login_attempts (ip_hash, created_at);
CREATE INDEX idx_attempts_email ON login_attempts (email, created_at);

-- ---------- events ----------
CREATE TABLE events (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  slug           TEXT NOT NULL UNIQUE,
  season         TEXT NOT NULL CHECK (season IN ('christmas', 'ramadan', 'spring', 'summer')),
  title_en       TEXT NOT NULL,
  title_ar       TEXT NOT NULL,
  tagline_en     TEXT NOT NULL DEFAULT '',
  tagline_ar     TEXT NOT NULL DEFAULT '',
  hours_en       TEXT NOT NULL DEFAULT '',
  hours_ar       TEXT NOT NULL DEFAULT '',
  venue_en       TEXT NOT NULL DEFAULT '',
  venue_ar       TEXT NOT NULL DEFAULT '',
  city_en        TEXT NOT NULL DEFAULT '',
  city_ar        TEXT NOT NULL DEFAULT '',
  maps_query     TEXT NOT NULL DEFAULT '',
  highlights_en  TEXT NOT NULL DEFAULT '[]',          -- JSON array of strings
  highlights_ar  TEXT NOT NULL DEFAULT '[]',
  tags           TEXT NOT NULL DEFAULT '[]',          -- free | kids | food | music | night | family
  vendors        TEXT NOT NULL DEFAULT 'soon' CHECK (vendors IN ('open', 'soon', 'closed')),
  start_at       TEXT NOT NULL,                       -- ISO 8601 with Beirut offset
  end_at         TEXT NOT NULL,
  published      INTEGER NOT NULL DEFAULT 1,
  cover_image_id INTEGER,
  created_by     INTEGER REFERENCES users (id) ON DELETE SET NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_events_start ON events (start_at);

CREATE TABLE event_images (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id    INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  key         TEXT NOT NULL UNIQUE,                   -- key of the image bytes in KV
  mime        TEXT NOT NULL,
  width       INTEGER,
  height      INTEGER,
  bytes       INTEGER NOT NULL,
  alt         TEXT NOT NULL DEFAULT '',
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_images_event ON event_images (event_id, sort);

-- ---------- audit log ----------
CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES users (id) ON DELETE SET NULL,
  user_email  TEXT,
  action      TEXT NOT NULL,
  target      TEXT,
  detail      TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_audit_created ON audit_log (created_at);

-- ---------- the festivals the website launched with ----------
INSERT INTO events (slug, season, title_en, title_ar, tagline_en, tagline_ar, hours_en, hours_ar, venue_en, venue_ar, city_en, city_ar, maps_query, highlights_en, highlights_ar, tags, vendors, start_at, end_at) VALUES ('christmas-village-2026', 'christmas', 'ARYS Christmas Village', 'قرية آريس الميلادية', 'Twinkle lights, hot chocolate and 80+ market tents in the heart of the city.', 'أضواء متلألئة، شوكولا ساخنة وأكثر من 80 خيمة في قلب المدينة.', 'Daily 4pm – 11pm · weekends from noon', 'يوميًا 4 – 11 مساءً · عطلة الأسبوع من الظهر', 'Beirut Souks', 'أسواق بيروت', 'Downtown Beirut', 'وسط بيروت', 'Beirut Souks, Beirut, Lebanon', '["80+ makers & food tents","Santa''s grotto & photo corner","Ornament-painting workshop for kids","Carol nights on the main stage","Roasted chestnuts & mulled juice"]', '["أكثر من 80 خيمة طعام وحِرف","مغارة بابا نويل وركن الصور","ورشة تلوين زينة الميلاد للأطفال","ليالي الترانيم على المسرح","كستناء مشوية وعصير ساخن"]', '["free","kids","food","music"]', 'open', '2026-12-11T16:00:00+02:00', '2026-12-20T23:00:00+02:00');
INSERT INTO events (slug, season, title_en, title_ar, tagline_en, tagline_ar, hours_en, hours_ar, venue_en, venue_ar, city_en, city_ar, maps_query, highlights_en, highlights_ar, tags, vendors, start_at, end_at) VALUES ('winter-wonderland-kids-2026', 'christmas', 'Winter Wonderland Kids Day', 'يوم عجائب الشتاء للأطفال', 'Snow machines, clowns, magic shows and a giant bouncy castle.', 'آلات ثلج، مهرجون، عروض سحرية وقلعة نطّاطة عملاقة.', '11am – 7pm', '11 صباحًا – 7 مساءً', 'Jounieh Old Souk', 'سوق جونية القديم', 'Jounieh', 'جونية', 'Jounieh Old Souk, Lebanon', '["Meet the snow characters","Clowns & a magician show","Face painting & balloon art","Bouncy castles","Cookie decorating table"]', '["لقاء شخصيات الثلج","مهرجون وعرض ساحر","رسم على الوجوه وفن البالونات","قلاع نطّاطة","طاولة تزيين الكوكيز"]', '["kids","family","food"]', 'open', '2026-12-27T11:00:00+02:00', '2026-12-27T19:00:00+02:00');
INSERT INTO events (slug, season, title_en, title_ar, tagline_en, tagline_ar, hours_en, hours_ar, venue_en, venue_ar, city_en, city_ar, maps_query, highlights_en, highlights_ar, tags, vendors, start_at, end_at) VALUES ('ramadan-lantern-nights-2027', 'ramadan', 'Ramadan Lantern Nights', 'ليالي الفوانيس الرمضانية', 'A glowing night market after iftar — sweets, stories and suhoor under the lanterns.', 'سوق ليلي مضاء بعد الإفطار — حلويات، حكايات وسحور تحت الفوانيس.', 'Thu – Sun · 7pm till suhoor', 'الخميس – الأحد · من 7 مساءً حتى السحور', 'Beirut Waterfront', 'واجهة بيروت البحرية', 'Beirut', 'بيروت', 'Beirut Waterfront, Lebanon', '["Sweets alley: knefeh, atayef & kellaj","Hakawati storytelling circle","Lantern-making for kids","Oud & tarab nights","Suhoor tents till late"]', '["زاروب الحلويات: كنافة، قطايف وكلاج","حلقة الحكواتي","صناعة الفوانيس للأطفال","سهرات عود وطرب","خيم سحور حتى ساعة متأخرة"]', '["free","night","food","family"]', 'open', '2027-02-12T19:00:00+02:00', '2027-03-06T01:00:00+02:00');
INSERT INTO events (slug, season, title_en, title_ar, tagline_en, tagline_ar, hours_en, hours_ar, venue_en, venue_ar, city_en, city_ar, maps_query, highlights_en, highlights_ar, tags, vendors, start_at, end_at) VALUES ('eid-fun-fair-2027', 'ramadan', 'Eid Fun Fair', 'عيد الفرح', 'Three days of rides, games, mascots and eidiyeh surprises.', 'ثلاثة أيام من الألعاب والشخصيات ومفاجآت العيدية.', 'Noon – 10pm', 'الظهر – 10 مساءً', 'Saida Seafront', 'كورنيش صيدا', 'Saida', 'صيدا', 'Saida Corniche, Lebanon', '["Mini rides & carousel","Mascot parade every evening","Eidiyeh treasure hunt","Maamoul & sweets tents","Henna & face painting"]', '["ألعاب صغيرة ودوّامة خيل","استعراض الشخصيات كل مساء","لعبة البحث عن العيدية","خيم المعمول والحلويات","حنّة ورسم على الوجوه"]', '["kids","family","food"]', 'soon', '2027-03-10T12:00:00+02:00', '2027-03-12T22:00:00+02:00');
INSERT INTO events (slug, season, title_en, title_ar, tagline_en, tagline_ar, hours_en, hours_ar, venue_en, venue_ar, city_en, city_ar, maps_query, highlights_en, highlights_ar, tags, vendors, start_at, end_at) VALUES ('spring-bloom-fair-2027', 'spring', 'Spring Bloom Fair', 'معرض تفتّح الربيع', 'Flower stalls, an Easter egg hunt and makers in the old stone souk.', 'أكشاك زهور، بحث عن بيض الفصح وحِرفيون في السوق الحجري القديم.', '10am – 9pm', '10 صباحًا – 9 مساءً', 'Byblos Old Souk', 'سوق جبيل القديم', 'Byblos', 'جبيل', 'Byblos Old Souk, Lebanon', '["Flower & plant market","Easter egg hunt (Sat & Sun)","Handmade crafts & ceramics","Picnic lawn with live acoustic sets","Kite-making workshop"]', '["سوق الزهور والنباتات","البحث عن بيض الفصح (السبت والأحد)","حِرف يدوية وفخاريات","مرج للنزهات مع موسيقى حيّة","ورشة صناعة الطائرات الورقية"]', '["free","kids","family","music"]', 'soon', '2027-04-23T10:00:00+03:00', '2027-04-25T21:00:00+03:00');
INSERT INTO events (slug, season, title_en, title_ar, tagline_en, tagline_ar, hours_en, hours_ar, venue_en, venue_ar, city_en, city_ar, maps_query, highlights_en, highlights_ar, tags, vendors, start_at, end_at) VALUES ('summer-fest-2027', 'summer', 'ARYS Summer Fest', 'مهرجان آريس الصيفي', 'Sunset DJ sets, street food, water games and a night market by the sea.', 'موسيقى عند الغروب، أكل شارع، ألعاب مائية وسوق ليلي على البحر.', '4pm – midnight', '4 عصرًا – منتصف الليل', 'Batroun Seafront', 'شاطئ البترون', 'Batroun', 'البترون', 'Batroun, Lebanon', '["Sunset DJ sets","Food trucks & ice-cream lane","Water games for kids","Night market with 100+ tents","Fireworks finale"]', '["موسيقى DJ عند الغروب","شاحنات طعام وزاروب البوظة","ألعاب مائية للأطفال","سوق ليلي بأكثر من 100 خيمة","ختام بالألعاب النارية"]', '["music","food","night","kids"]', 'soon', '2027-07-16T16:00:00+03:00', '2027-07-18T23:59:00+03:00');
