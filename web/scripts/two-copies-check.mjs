// Proves that two copies of the app can share one database safely (what the VM will do behind nginx).
//   npm run build            (once, so .next holds the current code)
//   node scripts/two-copies-check.mjs
// It copies the local database to a temp file, starts two `next start` copies on it (ports 3200 / 3201) - the second one is started
// at the same moment as the first on purpose, so both run the migrations at once - then sends ~400 writes alternately to both copies
// with 20 in flight. Checks: no response >= 500, nothing "locked", every saved row is there, ids that are handed out are unique.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Database = require("better-sqlite3");
const ROOT = process.cwd();
const SRC_DB = path.join(ROOT, "data", "school.db");
const PORTS = [3200, 3201];
const SECRET = "two-copies-check-secret-0123456789";
const sleep = ms => new Promise(r => setTimeout(r, ms));

if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) { console.error("Run `npm run build` first."); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "twocopies-"));
const dbFile = path.join(tmp, "school.db");
// an older copy of the database on purpose: drop the newest tables so both copies have to migrate at the same moment
{
  const src = new Database(SRC_DB, { readonly: true });
  await src.backup(dbFile);
  src.close();
  const d = new Database(dbFile);
  d.exec("DROP TABLE IF EXISTS teacher_attendance");
  d.close();
}

const b64 = v => Buffer.from(v).toString("base64url");
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: "HS256" }));
  const body = b64(JSON.stringify({ role: "superadmin", sub: "superadmin", name: "Check", iatMs: Date.now(), iat: now, exp: now + 3600 }));
  return `${head}.${body}.${crypto.createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url")}`;
}
const cookie = `sid_superadmin=${token()}`;

const children = PORTS.map(port => spawn(process.execPath, [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port), "-H", "127.0.0.1"], {
  cwd: ROOT, env: { ...process.env, NODE_ENV: "production", AUTH_SECRET: SECRET, SQLITE_DB_PATH: dbFile }, stdio: ["ignore", "pipe", "pipe"],
}));
let serverLog = "";
for (const c of children) { c.stdout.on("data", d => (serverLog += d)); c.stderr.on("data", d => (serverLog += d)); }
const stop = () => { for (const c of children) { try { c.kill(); } catch { /* already gone */ } } };
process.on("exit", stop);

const base = port => `http://127.0.0.1:${port}`;
async function ready(port) {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base(port) + "/parent-login")).ok) return; } catch { /* starting */ } await sleep(1000); }
  throw new Error(`copy on ${port} did not start`);
}
await Promise.all(PORTS.map(ready));
console.log("Both copies are up.");

const problems = [];
const bad = [];
async function call(i, method, p, body) {
  const port = PORTS[i % PORTS.length];
  const r = await fetch(base(port) + p, { method, headers: { cookie, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (r.status >= 500 || /locked|SQLITE_BUSY/i.test(text)) bad.push(`${r.status} ${method} ${p} (copy ${port}): ${text.slice(0, 120)}`);
  let json = {}; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, json };
}
async function pool(n, size, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < n) { const i = next++; await fn(i); } }));
}

// 1. both copies migrate at once: the first request on each triggers it
await Promise.all(PORTS.map((_, i) => call(i, "GET", "/api/super-admin/teacher-attendance?date=2030-01-01")));

// 2. ids that are handed out by read-then-write code must stay unique: 40 teachers created at the same time on both copies
const stamp = Date.now().toString(36);
const made = [];
await pool(40, 20, async i => {
  const r = await call(i, "POST", "/api/super-admin/teachers", { name: `ZZTWO ${stamp} ${i}`, subjects: ["English"], classes: ["1"], phone: `9${String(Date.now()).slice(-6)}${String(i).padStart(3, "0")}`.slice(0, 10), email: "t@example.com" });
  if (r.status !== 200) problems.push(`teacher ${i}: ${r.status}`); else made.push({ id: r.json.id, code: r.json.teacherId });
});
if (new Set(made.map(m => m.code)).size !== made.length) problems.push("duplicate teacher ids were handed out");
if (new Set(made.map(m => m.id)).size !== made.length) problems.push("duplicate row ids");

// 3. a write storm: 300 attendance saves (one distinct past day each) for 5 teachers, alternating between the copies
const five = made.slice(0, 5);
const day = n => new Date(Date.now() - (n + 1) * 86400000).toISOString().split("T")[0];
await pool(300, 20, async i => {
  const r = await call(i, "POST", "/api/super-admin/teacher-attendance", { date: day(i), markedBy: "check", entries: five.map(t => ({ teacherId: t.id, status: i % 2 ? "Present" : "Absent" })) });
  if (r.status !== 200) problems.push(`attendance ${i}: ${r.status}`);
});

// 4. every row must be in the file
stop();
await sleep(1500);
const d = new Database(dbFile, { readonly: true });
const rows = d.prepare(`SELECT COUNT(*) AS n FROM teacher_attendance WHERE teacher_id IN (${five.map(t => t.id).join(",")})`).get().n;
const teachers = d.prepare("SELECT COUNT(*) AS n FROM teachers WHERE name LIKE ?").get(`ZZTWO ${stamp}%`).n;
d.close();
if (rows !== 300 * five.length) problems.push(`attendance rows: expected ${300 * five.length}, found ${rows}`);
if (teachers !== made.length) problems.push(`teachers: expected ${made.length}, found ${teachers}`);
if (bad.length) problems.push(`${bad.length} server errors, first: ${bad[0]}`);
if (/SQLITE_BUSY|database is locked/i.test(serverLog)) problems.push("the server log mentions a locked database");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`teachers created: ${made.length}, attendance rows saved: ${rows}`);
if (problems.length) { console.error("FAILED:\n - " + problems.join("\n - ")); process.exit(1); }
console.log("PASS: two copies on one database, no errors, no lost or duplicated rows.");
