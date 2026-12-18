// Quick load profile against the TEST server (never the real one): 20 / 100 / 200 simultaneous connections
// on a public page, a lightweight API and the heaviest admin API. Writes JSON for the report.
import autocannon from "autocannon";
import fs from "node:fs";

const PORT = Number(process.env.TEST_PORT || 3100);
const BASE = `http://127.0.0.1:${PORT}`;
const out = process.argv[2];

const targets = [
  { name: "Public login page", path: "/parent-login" },
  { name: "Public website content API", path: "/api/content/website-content" },
  { name: "Admin dashboard data (heaviest)", path: "/api/super-admin/dashboard-stats" },
];
const levels = [20, 100, 200];
const results = [];

for (const t of targets) {
  for (const connections of levels) {
    const r = await autocannon({ url: BASE + t.path, connections, duration: 6, timeout: 30 });
    results.push({
      target: t.name, path: t.path, connections,
      reqPerSec: Math.round(r.requests.average),
      p50: r.latency.p50, p97_5: r.latency.p97_5, p99: r.latency.p99, max: r.latency.max,
      non2xx: r.non2xx, errors: r.errors, timeouts: r.timeouts, total: r.requests.total,
    });
    console.log(`${t.name} @${connections}: ${Math.round(r.requests.average)} req/s, p99 ${r.latency.p99} ms, errors ${r.errors}, non-2xx ${r.non2xx}`);
  }
}
if (out) fs.writeFileSync(out, JSON.stringify({ results }, null, 2));
const bad = results.filter(r => r.errors > 0 || r.timeouts > 0 || r.non2xx > 0);
if (bad.length) { console.error(`${bad.length} load level(s) had errors/timeouts/non-2xx`); process.exit(1); }
