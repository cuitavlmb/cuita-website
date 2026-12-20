import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { CATALOG_VERSION, ITEMS, MARKETS } from "./catalog";
import { distanceKm } from "./karnataka";

// One SQLite file for the whole app. better-sqlite3 is synchronous, so every statement and every db.transaction()
// runs to the end before another request can touch the database; no locking code is needed in the routes.

export const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR || "./data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

const g = globalThis as typeof globalThis & { _farmDb?: Database.Database };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('farmer','buyer')),
  name TEXT NOT NULL,
  phone TEXT UNIQUE,                    -- 10 digits; NULL only right after a Google sign-in until the user gives it
  password_hash TEXT,                   -- NULL for Google-only accounts
  google_id TEXT UNIQUE,
  email TEXT,
  village TEXT, taluk TEXT, district TEXT,
  lat REAL, lng REAL,
  lang TEXT NOT NULL DEFAULT 'kn',
  verified INTEGER NOT NULL DEFAULT 0,  -- admin checked this person ("✓ verified")
  blocked INTEGER NOT NULL DEFAULT 0,   -- admin blocked: cannot log in, posts hidden
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  admin_id INTEGER REFERENCES admins(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS markets (
  id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, name_en TEXT NOT NULL, name_kn TEXT NOT NULL,
  emoji TEXT, image TEXT, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, market_id INTEGER NOT NULL REFERENCES markets(id),
  name_en TEXT NOT NULL, name_kn TEXT NOT NULL, emoji TEXT, image TEXT,
  default_unit TEXT NOT NULL DEFAULT 'kg',
  agmark_names TEXT,                    -- '|' separated Agmarknet commodity names
  price_basis TEXT NOT NULL DEFAULT 'quintal',  -- how Agmarknet quotes it: quintal | head (animals) | other
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS uploads (
  id INTEGER PRIMARY KEY, owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, owner_admin_id INTEGER,
  kind TEXT NOT NULL CHECK (kind IN ('image','video','audio')), filename TEXT NOT NULL UNIQUE, mime TEXT NOT NULL,
  size INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY,
  farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id),
  quantity REAL NOT NULL, unit TEXT NOT NULL,
  price REAL NOT NULL,                  -- rupees per unit
  price_per_kg REAL,                    -- filled when the unit is a weight, for comparing with mandi prices
  description TEXT,
  available_from TEXT,                  -- YYYY-MM-DD (harvest date); NULL = now
  organic INTEGER NOT NULL DEFAULT 0,
  village TEXT, taluk TEXT, district TEXT, lat REAL, lng REAL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','sold','expired','deleted','removed')),
  views INTEGER NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  expiry_reminded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS posts_status ON posts(status, item_id);
CREATE INDEX IF NOT EXISTS posts_farmer ON posts(farmer_id);
CREATE TABLE IF NOT EXISTS post_media (
  id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  upload_id INTEGER NOT NULL REFERENCES uploads(id), sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS saved_posts (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, post_id)
);
CREATE TABLE IF NOT EXISTS prices (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id),
  commodity TEXT NOT NULL, variety TEXT, mandi TEXT NOT NULL, district TEXT, district_key TEXT,
  date TEXT NOT NULL,                   -- YYYY-MM-DD
  min_price REAL, max_price REAL, modal_price REAL,   -- rupees per quintal, as Agmarknet gives them
  UNIQUE (item_id, mandi, variety, date)
);
CREATE INDEX IF NOT EXISTS prices_item_date ON prices(item_id, date);
CREATE TABLE IF NOT EXISTS price_sync (
  id INTEGER PRIMARY KEY, started_at TEXT NOT NULL, finished_at TEXT, ok INTEGER, rows INTEGER, message TEXT
);
CREATE TABLE IF NOT EXISTS chats (
  id INTEGER PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_message_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (post_id, buyer_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('text','image','audio','location')),
  text TEXT, upload_id INTEGER REFERENCES uploads(id),
  lat REAL, lng REAL,                   -- type 'location' (text = address)
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id, id);
CREATE TABLE IF NOT EXISTS ads (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT,
  upload_id INTEGER REFERENCES uploads(id),
  link TEXT, phone TEXT,
  district TEXT,                        -- NULL = everyone
  audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all','farmer','buyer')),
  starts_on TEXT, ends_on TEXT,         -- YYYY-MM-DD, inclusive
  active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY, reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS blocks (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, blocked_id)
);
CREATE TABLE IF NOT EXISTS price_alerts (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id), district TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('above','below')),
  price_per_kg REAL NOT NULL,
  last_fired_on TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS searches (
  id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  item_id INTEGER REFERENCES items(id), market_id INTEGER, district TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS device_tokens (
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT NOT NULL, data TEXT, read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings ( key TEXT PRIMARY KEY, value TEXT );
`;

/** Databases made before location messages: rebuild `messages` once (SQLite cannot change a CHECK constraint). */
function migrateMessages(db: Database.Database) {
  const cols = db.prepare(`PRAGMA table_info(messages)`).all() as { name: string }[];
  if (cols.some(c => c.name === "lat")) return;
  db.pragma("foreign_keys = OFF");
  db.transaction(() => {
    db.exec(`CREATE TABLE messages_v2 (
      id INTEGER PRIMARY KEY,
      chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('text','image','audio','location')),
      text TEXT, upload_id INTEGER REFERENCES uploads(id),
      lat REAL, lng REAL,
      read_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO messages_v2 (id,chat_id,sender_id,type,text,upload_id,read_at,created_at)
      SELECT id,chat_id,sender_id,type,text,upload_id,read_at,created_at FROM messages;
    DROP TABLE messages;
    ALTER TABLE messages_v2 RENAME TO messages;
    CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id, id);`);
  })();
  db.pragma("foreign_keys = ON");
}

function seed(db: Database.Database) {
  // databases made before price_basis existed
  const cols = db.prepare(`PRAGMA table_info(items)`).all() as { name: string }[];
  if (!cols.some(c => c.name === "price_basis")) db.exec(`ALTER TABLE items ADD COLUMN price_basis TEXT NOT NULL DEFAULT 'quintal'`);

  const insM = db.prepare(`INSERT INTO markets (key,name_en,name_kn,emoji,sort) VALUES (?,?,?,?,?) ON CONFLICT(key) DO NOTHING`);
  const insI = db.prepare(`INSERT INTO items (key,market_id,name_en,name_kn,emoji,default_unit,agmark_names,price_basis)
    VALUES (?,(SELECT id FROM markets WHERE key=?),?,?,?,?,?,?) ON CONFLICT(key) DO NOTHING`);
  const ver = Number((db.prepare(`SELECT value FROM settings WHERE key='catalog_version'`).get() as { value: string } | undefined)?.value ?? 0);
  db.transaction(() => {
    for (const m of MARKETS) insM.run(m.key, m.en, m.kn, m.emoji, m.sort);
    for (const i of ITEMS) insI.run(i.key, i.market, i.en, i.kn, i.emoji, i.unit, i.agmark?.join("|") ?? null, i.basis ?? "quintal");
    if (ver < CATALOG_VERSION) {
      // Once per catalog version: add new Agmarknet names to existing items (keeping any the admin added) and set the price basis.
      const get = db.prepare(`SELECT agmark_names FROM items WHERE key=?`);
      const upd = db.prepare(`UPDATE items SET agmark_names=?, price_basis=? WHERE key=?`);
      for (const i of ITEMS) {
        const cur = ((get.get(i.key) as { agmark_names: string | null } | undefined)?.agmark_names ?? "").split("|").filter(Boolean);
        const names = [...cur.filter(n => !(i.key === "coconut" && n === "Copra")), ...(i.agmark ?? []).filter(n => !cur.includes(n))];
        upd.run(names.length ? names.join("|") : null, i.basis ?? "quintal", i.key);
      }
      db.prepare(`INSERT INTO settings (key,value) VALUES ('catalog_version',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run(String(CATALOG_VERSION));
    }
  })();
}

function open(): Database.Database {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const db = new Database(path.join(DATA_DIR, "farm.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 8000");
  db.pragma("synchronous = NORMAL");
  db.pragma("foreign_keys = ON");
  db.function("dist_km", { deterministic: true }, (a: unknown, b: unknown, c: unknown, d: unknown) =>
    a == null || b == null || c == null || d == null ? null : distanceKm(Number(a), Number(b), Number(c), Number(d)));
  db.exec(SCHEMA);
  migrateMessages(db);
  seed(db);
  return db;
}

export function getDb(): Database.Database {
  return (g._farmDb ??= open());
}

/** Today's date in India (YYYY-MM-DD). */
export function todayIST(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}
export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
