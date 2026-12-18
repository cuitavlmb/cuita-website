// ONE COMMAND to test the whole app:   npm run test:all
//
// Prepares a temp copy of the database, builds and starts the app on a test port, runs unit + API + security
// tests (Vitest) and browser tests (Playwright), a quick load test, checks the real database was not touched,
// then writes the report to tests/reports/<date_time>/ (and tests/reports/latest/).
//
// Options:  --quick        skip the load test and PDF tests
//           --only X       unit | api | fields | e2e   (run just that group; "api" and "e2e" need the server)
//           --skip-build   reuse the existing .next build (only if the source has not changed)
//           --keep         keep the temp database after the run (debugging)
//           --headed       show the browser during e2e tests
//           --grep TEXT    only run tests whose title contains TEXT (a test ID such as API-EXM works)
//           --no-load      skip only the load test
//           --no-static    skip the TypeScript stages (faster re-runs while developing tests)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
if (!fs.existsSync(path.join(ROOT, "package.json")) || !fs.existsSync(path.join(ROOT, "src", "app"))) {
  console.error("Run this from the web/ folder:  cd web && npm run test:all");
  process.exit(2);
}

const args = process.argv.slice(2);
const has = f => args.includes(f);
const val = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const QUICK = has("--quick"), ONLY = val("--only"), SKIP_BUILD = has("--skip-build"), KEEP = has("--keep"), HEADED = has("--headed");
const GREP = val("--grep"), NO_LOAD = has("--no-load") || QUICK;
const want = g => !ONLY || ONLY === g;

const PORT = Number(process.env.TEST_PORT || 3100);
const TMP = path.join(ROOT, "tests", ".tmp");
const TEST_DB = path.join(TMP, "test.db");
const REAL_DB = path.join(ROOT, "data", "school.db");
const UPLOADS = path.join(ROOT, "public", "images", "uploads");
const d0 = new Date(), pad = n => String(n).padStart(2, "0");
const stamp = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}_${pad(d0.getHours())}${pad(d0.getMinutes())}${pad(d0.getSeconds())}`;
const REPORT_DIR = path.join(ROOT, "tests", "reports", stamp);
fs.mkdirSync(REPORT_DIR, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

const stages = [];            // { name, ok, ms, skipped?, note? }
const t0 = Date.now();
const log = (m) => console.log(`\n\x1b[1;36m▶ ${m}\x1b[0m`);
const sha = f => (fs.existsSync(f) ? crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex") : "missing");

function run(name, cmd, cmdArgs, { env = {}, logName } = {}) {
  return new Promise(resolve => {
    const start = Date.now();
    const out = fs.createWriteStream(path.join(REPORT_DIR, `${logName || name}.log`));
    const child = spawn(cmd, cmdArgs, { cwd: ROOT, shell: true, env: { ...process.env, ...env }, windowsHide: true });
    child.stdout.on("data", d => { process.stdout.write(d); out.write(d); });
    child.stderr.on("data", d => { process.stderr.write(d); out.write(d); });
    child.on("close", code => { out.end(); resolve({ code, ms: Date.now() - start }); });
  });
}
const stage = (name, r, note) => stages.push({ name, ok: r.code === 0, ms: r.ms, note });

function listFiles(dir, base = dir, acc = new Set()) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, acc); else acc.add(path.relative(base, p));
  }
  return acc;
}

let server = null;
function stopServer() {
  if (!server) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-server.pid);
  } catch { /* already gone */ }
  server = null;
}
process.on("SIGINT", () => { stopServer(); process.exit(130); });

async function waitForServer(ms = 90000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/`, { signal: AbortSignal.timeout(3000) }); if (r.status < 500) return true; } catch { /* not yet */ }
    await new Promise(r => setTimeout(r, 1000));
  }
  return false;
}

(async () => {
  console.log(`\nSchool app full test run  ->  report: ${path.relative(ROOT, REPORT_DIR)}`);

  // 1. PREPARE -------------------------------------------------------------------------------------------
  log("1/8 Prepare: temp copy of the database");
  const needServer = want("api") || want("e2e") || !ONLY;
  const realHashBefore = sha(REAL_DB);
  const uploadsBefore = listFiles(UPLOADS);
  for (const ext of ["", "-wal", "-shm"]) fs.rmSync(TEST_DB + ext, { force: true });
  try {
    const Database = require("better-sqlite3");
    const src = new Database(REAL_DB, { readonly: true });
    await src.backup(TEST_DB);
    src.close();
    stages.push({ name: "Prepare temp database", ok: true, ms: 0, note: "copied data/school.db -> tests/.tmp/test.db" });
  } catch (e) {
    stages.push({ name: "Prepare temp database", ok: false, ms: 0, note: String(e) });
    console.error("Could not copy the database:", e);
  }

  // Login settings for the test server and the tests (the same names the VM uses). The test super admin password is admin@2026.
  const bcrypt = createRequire(import.meta.url)("bcryptjs");
  const env = {
    SQLITE_DB_PATH: TEST_DB, TEST_PORT: String(PORT), NEXT_DIST_DIR: ".next-test", FCM_DISABLED: "1", REMINDER_TICK_MS: "2000", TEST_REPORT_DIR: REPORT_DIR, FORCE_COLOR: "0",
    // uploaded test photos / videos go to a temporary folder, never to the real data/media
    MEDIA_DIR: path.join(ROOT, "tests", ".tmp", "media"),
    AUTH_SECRET: crypto.randomBytes(32).toString("hex"), SUPERADMIN_USER: "superadmin", SUPERADMIN_HASH_B64: Buffer.from(bcrypt.hashSync("admin@2026", 4)).toString("base64"),
  };

  // 2. STATIC --------------------------------------------------------------------------------------------
  if (has("--no-static")) stages.push({ name: "TypeScript", ok: true, ms: 0, skipped: true, note: "--no-static" });
  else {
    log("2/8 Static checks: TypeScript");
    stage("TypeScript (tsc --noEmit)", await run("tsc", "npx", ["tsc", "--noEmit"]));
    stage("TypeScript (test code)", await run("tsc-tests", "npx", ["tsc", "--noEmit", "-p", "tests/tsconfig.json"]));
  }

  if (needServer) {
    if (!SKIP_BUILD) {
      log("Building the app (next build --webpack) - a few minutes");
      stage("Production build", await run("build", "npx", ["next", "build", "--webpack"], { env: { SQLITE_DB_PATH: TEST_DB, AUTH_SECRET: env.AUTH_SECRET, NEXT_DIST_DIR: ".next-test" } }));
    } else stages.push({ name: "Production build", ok: true, ms: 0, skipped: true, note: "--skip-build" });

    // 3. START SERVER ------------------------------------------------------------------------------------
    log(`3/8 Starting the test server on port ${PORT}`);
    const serverLog = fs.createWriteStream(path.join(REPORT_DIR, "server.log"));
    server = spawn("npx", ["next", "start", "-p", String(PORT)], { cwd: ROOT, shell: true, env: { ...process.env, ...env, NODE_ENV: "production" }, windowsHide: true });
    server.stdout.on("data", d => serverLog.write(d)); server.stderr.on("data", d => serverLog.write(d));
    const up = await waitForServer();
    stages.push({ name: "Test server start", ok: up, ms: 0, note: up ? `http://127.0.0.1:${PORT}` : "server did not become ready (see server.log)" });
    if (!up) { stopServer(); }
  }

  const serverUp = !needServer || !!server;
  const vitestJson = path.join(REPORT_DIR, "vitest.json");
  const grepArgs = GREP ? ["-t", `"${GREP}"`] : [];

  // 4. VITEST --------------------------------------------------------------------------------------------
  if (want("unit") || want("api") || want("fields")) {
    const dirs = ONLY ? [`tests/${ONLY}`] : ["tests/unit", "tests/api", "tests/fields"];
    const needsApi = dirs.some(d => d.includes("api"));
    if (needsApi && !serverUp) {
      stages.push({ name: "Unit + API + security tests", ok: false, ms: 0, note: "skipped: test server is not running" });
    } else {
      log("4/8 Unit + API + security + coverage-gate tests (Vitest)");
      stage("Unit + API + security tests", await run("vitest", "npx", ["vitest", "run", ...dirs, "--reporter=default", "--reporter=json", `--outputFile.json="${vitestJson}"`, ...grepArgs], { env }));
    }
  }

  // 5. PLAYWRIGHT ----------------------------------------------------------------------------------------
  const hasE2E = fs.existsSync(path.join(ROOT, "tests", "e2e")) && fs.readdirSync(path.join(ROOT, "tests", "e2e")).some(f => f.endsWith(".spec.ts"));
  if (want("e2e") && hasE2E) {
    if (!serverUp) stages.push({ name: "Browser (end-to-end) tests", ok: false, ms: 0, note: "skipped: test server is not running" });
    else {
      log("5/8 Browser tests (Playwright, Chrome)");
      const pwArgs = ["playwright", "test"];
      if (QUICK) pwArgs.push("--grep-invert", "@pdf");
      if (GREP) pwArgs.push("--grep", `"${GREP}"`);
      if (HEADED) pwArgs.push("--headed");
      stage("Browser (end-to-end) tests", await run("playwright", "npx", pwArgs, { env }));
    }
  }

  // 6. LOAD ----------------------------------------------------------------------------------------------
  if (!ONLY || ONLY === "load") {
    if (NO_LOAD) stages.push({ name: "Load test", ok: true, ms: 0, skipped: true, note: "skipped (--quick / --no-load)" });
    else if (!serverUp) stages.push({ name: "Load test", ok: false, ms: 0, note: "skipped: test server is not running" });
    else { log("6/8 Load test (autocannon)"); stage("Load test", await run("load", "node", ["scripts/test-load.mjs", path.join(REPORT_DIR, "load.json")], { env })); }
  }

  // 7. VERIFY + CLEAN UP --------------------------------------------------------------------------------
  log("7/8 Verify the real database was not touched, clean up");
  stopServer();
  await new Promise(r => setTimeout(r, 1500));
  const realHashAfter = sha(REAL_DB);
  const untouched = realHashBefore === realHashAfter;
  stages.push({ name: "Real database untouched", ok: untouched, ms: 0, note: untouched ? "data/school.db checksum identical before and after" : "CHECKSUM CHANGED (was another server/app writing to data/school.db during the run?)" });
  let removed = 0;
  for (const f of listFiles(UPLOADS)) if (!uploadsBefore.has(f)) { fs.rmSync(path.join(UPLOADS, f), { force: true }); removed++; }
  if (removed) stages.push({ name: "Test uploads cleaned", ok: true, ms: 0, note: `${removed} file(s) created by tests were removed from public/images/uploads` });
  if (!KEEP) for (const ext of ["", "-wal", "-shm"]) fs.rmSync(TEST_DB + ext, { force: true });

  // 8. REPORT --------------------------------------------------------------------------------------------
  log("8/8 Writing the report");
  fs.writeFileSync(path.join(REPORT_DIR, "stages.json"), JSON.stringify({ stages, started: new Date(t0).toISOString(), ms: Date.now() - t0, args }, null, 2));
  const rep = await run("report", "node", ["scripts/test-report.mjs", REPORT_DIR], { env });
  const latest = path.join(ROOT, "tests", "reports", "latest");
  fs.rmSync(latest, { recursive: true, force: true });
  fs.cpSync(REPORT_DIR, latest, { recursive: true });

  let verdict = "FAIL";
  try { verdict = JSON.parse(fs.readFileSync(path.join(REPORT_DIR, "results.json"), "utf8")).verdict; } catch { /* report failed */ }
  console.log(`\n${verdict === "PASS" ? "\x1b[1;32m" : "\x1b[1;31m"}RESULT: ${verdict}\x1b[0m   (${Math.round((Date.now() - t0) / 1000)} s)`);
  console.log(`Report:  ${path.join(latest, "index.html")}\n         ${path.join(latest, "TEST-REPORT.md")}\n`);
  process.exit(rep.code === 0 && verdict === "PASS" ? 0 : 1);
})().catch(e => { stopServer(); console.error(e); process.exit(1); });
