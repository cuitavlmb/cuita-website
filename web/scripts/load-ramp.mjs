// Stepped load test: how many simultaneous users can the server take before it goes "busy"?
//
//   node scripts/load-ramp.mjs                                   (public pages only, against the VM)
//   LOAD_ROLE=superadmin LOAD_LOGIN_USER=... LOAD_LOGIN_PASS=... node scripts/load-ramp.mjs
//   BASE_URL=http://localhost:3000 node scripts/load-ramp.mjs --levels 10,20 --step-seconds 5
//
// Options:  --levels 10,20,30,50,75,100,150,200,300,500   simultaneous users per step
//           --step-seconds 15    length of one step         --cooldown 10   pause between steps
//           --scenarios public,mix,heavy                   (mix needs a login, see above)
// Only GET requests are sent, so no data is changed. A real login is read from the environment and never stored.
// A step PASSES with 0 errors/timeouts, 0 responses >= 500 and p95 <= 3 s (p99 <= 8 s). The ramp of a scenario stops at the first
// failing step; then the script waits for the server to answer again and reports how long that took.
import autocannon from "autocannon";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const val = (f, d) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : d; };
const BASE = (process.env.BASE_URL || "http://34.14.147.152").replace(/\/$/, "");
const LEVELS = val("--levels", "10,20,30,50,75,100,150,200,300,500").split(",").map(Number).filter(n => n > 0).slice(0, 20);
const STEP = Number(val("--step-seconds", "15"));
const COOL = Number(val("--cooldown", "10"));
const WANT = val("--scenarios", "public,mix,heavy").split(",");
const HARD_CAP = 500;
const ROLE = process.env.LOAD_ROLE || "superadmin";
const USER = process.env.LOAD_LOGIN_USER, PASS = process.env.LOAD_LOGIN_PASS;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const MAX_P95 = 3000, MAX_P99 = 8000;

// ---- login (once), the cookie is reused by every simulated user
async function login() {
  if (!USER || !PASS) return null;
  const r = await fetch(`${BASE}/api/${ROLE === "superadmin" ? "super-admin" : ROLE}/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: USER, password: PASS }),
  });
  if (!r.ok) { console.error(`Login as ${ROLE} failed (${r.status}); the logged-in scenarios are skipped.`); return null; }
  const set = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get("set-cookie") || ""];
  return set.map(c => c.split(";")[0]).filter(Boolean).join("; ") || null;
}

const MIX = {
  superadmin: ["/api/super-admin/dashboard-stats", "/api/super-admin/students", "/api/super-admin/teachers", "/api/super-admin/classes", "/api/super-admin/fee-structure"],
  teacher: ["/api/teacher/me", "/api/teacher/students", "/api/teacher/messages"],
  parent: ["/api/parent/students", "/api/parent/messages"],
  accountant: ["/api/super-admin/students", "/api/super-admin/dashboard-stats"],
};

async function firstReceiptNo(cookie) {
  try {
    const r = await fetch(`${BASE}/api/super-admin/dashboard-stats`, { headers: { cookie } });
    const j = await r.json();
    return j.feeCollections?.[0]?.receipt_no || null;
  } catch { return null; }
}

// ---- one step
async function step(requests, connections, headers) {
  const r = await autocannon({ url: BASE, connections, duration: STEP, timeout: 30, headers, requests });
  const bad5xx = (r["5xx"] || 0);
  const out = {
    users: connections, reqPerSec: Math.round(r.requests.average), total: r.requests.total,
    p50: r.latency.p50, p95: r.latency.p97_5, p99: r.latency.p99, max: r.latency.max,
    errors: r.errors, timeouts: r.timeouts, non2xx: r.non2xx, serverErrors: bad5xx,
  };
  const reasons = [];
  if (out.errors > 0) reasons.push(`${out.errors} connection errors`);
  if (out.timeouts > 0) reasons.push(`${out.timeouts} timeouts`);
  if (out.serverErrors > 0) reasons.push(`${out.serverErrors} responses >= 500`);
  if (out.non2xx > 0 && out.serverErrors === 0) reasons.push(`${out.non2xx} non-2xx responses`);
  if (out.p95 > MAX_P95) reasons.push(`p95 ${out.p95} ms > ${MAX_P95}`);
  if (out.p99 > MAX_P99) reasons.push(`p99 ${out.p99} ms > ${MAX_P99}`);
  out.pass = reasons.length === 0;
  out.reasons = reasons;
  return out;
}

async function waitForRecovery() {
  const t0 = Date.now();
  while (Date.now() - t0 < 120_000) {
    try { const r = await fetch(`${BASE}/parent-login`, { signal: AbortSignal.timeout(5000) }); if (r.ok) return Math.round((Date.now() - t0) / 1000); } catch { /* still down */ }
    await sleep(2000);
  }
  return null;
}

const cpuBusy = () => { const c = os.cpus(); let idle = 0, total = 0; for (const x of c) { for (const k of Object.keys(x.times)) total += x.times[k]; idle += x.times.idle; } return { idle, total }; };

// ---- main
const scenarios = [];
const cookie = await login();
if (WANT.includes("public")) scenarios.push({ name: "Public pages", cap: HARD_CAP, headers: {}, requests: [{ method: "GET", path: "/parent-login" }, { method: "GET", path: "/api/content/website-content" }] });
if (WANT.includes("mix")) {
  if (cookie) scenarios.push({ name: `Logged-in read mix (${ROLE})`, cap: HARD_CAP, headers: { cookie }, requests: (MIX[ROLE] || MIX.superadmin).map(p => ({ method: "GET", path: p })) });
  else console.log("Logged-in scenario skipped: set LOAD_LOGIN_USER / LOAD_LOGIN_PASS (and LOAD_ROLE) to include it.");
}
if (WANT.includes("heavy") && cookie && ROLE === "superadmin") {
  const no = await firstReceiptNo(cookie);
  if (no) scenarios.push({ name: "Heavy: receipt PDF", cap: 100, headers: { cookie }, requests: [{ method: "GET", path: `/api/pdf/receipt?receiptNo=${encodeURIComponent(no)}` }] });
  else console.log("Heavy scenario skipped: no receipt found to download.");
}
if (scenarios.length === 0) { console.error("Nothing to run."); process.exit(2); }

const minutes = Math.ceil(scenarios.length * LEVELS.length * (STEP + COOL) / 60);
console.log(`\nTarget ${BASE}\nScenarios: ${scenarios.map(s => s.name).join(" | ")}\nSimultaneous users: ${LEVELS.join(", ")}  (${STEP}s each, ${COOL}s pause)  ~${minutes} min at most\n`);
console.log("Watch the server in another window:  watch -n5 'uptime; free -h | head -2'   |   sudo journalctl -u school -f   |   sudo tail -f /var/log/nginx/error.log\n");

const report = [];
for (const sc of scenarios) {
  console.log(`=== ${sc.name} ===`);
  const rows = [];
  let safe = 0, breakAt = null, recovery = null;
  for (const users of LEVELS) {
    if (users > sc.cap) { console.log(`  (stopped at the ${sc.cap}-user cap for this scenario)`); break; }
    const c0 = cpuBusy();
    const r = await step(sc.requests, users, sc.headers);
    const c1 = cpuBusy();
    r.clientCpuPct = Math.round(100 * (1 - (c1.idle - c0.idle) / Math.max(1, c1.total - c0.total)));
    rows.push(r);
    console.log(`  ${String(users).padStart(3)} users: ${String(r.reqPerSec).padStart(5)} req/s  p50 ${r.p50} ms  p95 ${r.p95} ms  p99 ${r.p99} ms  errors ${r.errors}  5xx ${r.serverErrors}  timeouts ${r.timeouts}  [my PC cpu ${r.clientCpuPct}%]  ${r.pass ? "PASS" : "FAIL: " + r.reasons.join(", ")}`);
    if (r.clientCpuPct > 90) console.log("    note: this PC was almost fully busy, so the server may be able to take more than shown.");
    if (!r.pass) {
      breakAt = users;
      console.log("  Server is struggling - stopping this ramp and waiting for it to recover...");
      recovery = await waitForRecovery();
      console.log(recovery === null ? "  The server did NOT answer again within 2 minutes - check it on the VM!" : `  Recovered after ${recovery} s.`);
      break;
    }
    safe = users;
    await sleep(COOL * 1000);
  }
  report.push({ scenario: sc.name, safeUsers: safe, breakingPoint: breakAt, recoverySeconds: recovery, steps: rows });
  if (recovery === null && breakAt) { console.log("Stopping all scenarios because the server has not recovered."); break; }
  await sleep(COOL * 1000);
}

console.log("\n===== SUMMARY =====");
for (const r of report) console.log(`${r.scenario}: handles ${r.safeUsers} simultaneous users cleanly; ${r.breakingPoint ? `first problem at ${r.breakingPoint}${r.recoverySeconds === null ? " (did not recover)" : ` (recovered in ${r.recoverySeconds} s)`}` : "no problem up to the highest level tried"}`);

const dir = path.join(process.cwd(), "tests", "reports");
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
const file = path.join(dir, `load-ramp-${stamp}.json`);
fs.writeFileSync(file, JSON.stringify({ base: BASE, role: ROLE, stepSeconds: STEP, thresholds: { p95: MAX_P95, p99: MAX_P99 }, report }, null, 2));
console.log(`Saved ${file}`);
