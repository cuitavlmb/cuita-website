// Create or reset an admin login for the web panel:  npm run make-admin -- <username> <password>
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

const [username, password] = process.argv.slice(2);
if (!username || !password || password.length < 8) { console.error("Usage: npm run make-admin -- <username> <password (8+ chars)>"); process.exit(1); }
const dir = path.resolve(process.env.DATA_DIR || "./data");
fs.mkdirSync(dir, { recursive: true });
const db = new Database(path.join(dir, "farm.db"));
db.exec(`CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
db.prepare(`INSERT INTO admins (username,password_hash) VALUES (?,?) ON CONFLICT(username) DO UPDATE SET password_hash=excluded.password_hash`)
  .run(username.trim().toLowerCase(), bcrypt.hashSync(password, 10));
console.log(`Admin '${username.trim().toLowerCase()}' is ready. Log in at /admin`);
