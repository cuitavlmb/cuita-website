// "N people open the website" test: every virtual person loads the page the way a browser does
// (the HTML, then every script / stylesheet / image it points to, 6 at a time, then the content API the page calls).
//
//   node scripts/load-pageopen.mjs                          300 people at once on the VM home page
//   node scripts/load-pageopen.mjs --users 300 --spread 0   (0 = all start at the same moment; 10 = arrivals spread over 10 s)
//   node scripts/load-pageopen.mjs --path /parent-login --users 100
//   BASE_URL=http://localhost:3000 node scripts/load-pageopen.mjs --users 20
// Only GET requests, nothing is changed. A person "succeeds" when the HTML and every file came back (status < 400)
// and the whole page took no longer than 10 s.
const args = process.argv.slice(2);
const val = (f, d) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : d; };
const BASE = (process.env.BASE_URL || "http://34.14.147.152").replace(/\/$/, "");
const USERS = Number(val("--users", "300"));
const SPREAD = Number(val("--spread", "0"));          // seconds over which people arrive
const PATHNAME = val("--path", "/");
const MAX_OK_MS = 10_000;
const PARALLEL = 6;                                    // like a browser's connections per site
const sleep = ms => new Promise(r => setTimeout(r, ms));

function assetsOf(html) {
  const urls = new Set();
  for (const m of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    const u = m[1];
    if (/^(https?:)?\/\//.test(u) && !u.startsWith(BASE)) continue;       // other sites are not our load
    if (/\.(js|css|png|jpe?g|svg|webp|gif|ico|woff2?)(\?|$)/i.test(u) || u.startsWith("/_next/") || u.startsWith("/images/") || u.startsWith("/api/content/uploads/")) urls.add(u.startsWith("http") ? u : BASE + u);
  }
  for (const m of html.matchAll(/\\?"(\/_next\/static\/[^"\\]+|\/images\/[^"\\]+)\\?"/g)) urls.add(BASE + m[1]);
  return [...urls];
}

async function get(url) {
  const t0 = performance.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    const buf = await r.arrayBuffer();
    return { ok: r.status < 400, status: r.status, bytes: buf.byteLength, ms: performance.now() - t0, text: null, buf };
  } catch (e) { return { ok: false, status: 0, bytes: 0, ms: performance.now() - t0, error: String(e.name || e) }; }
}

async function onePerson() {
  const t0 = performance.now();
  const page = await get(BASE + PATHNAME);
  const failures = [];
  if (!page.ok) return { ok: false, ms: performance.now() - t0, files: 0, bytes: 0, failures: [`page ${page.status || page.error}`], htmlMs: page.ms };
  const html = Buffer.from(page.buf).toString("utf8");
  const files = assetsOf(html);
  files.push(BASE + "/api/content/website-content");
  let bytes = page.bytes, next = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (next < files.length) {
      const u = files[next++];
      const r = await get(u);
      bytes += r.bytes;
      if (!r.ok) failures.push(`${r.status || r.error} ${u.replace(BASE, "")}`);
    }
  }));
  const ms = performance.now() - t0;
  return { ok: failures.length === 0 && ms <= MAX_OK_MS, ms, files: files.length + 1, bytes, failures, htmlMs: page.ms };
}

const pct = (arr, p) => arr.length ? Math.round(arr[Math.min(arr.length - 1, Math.floor(arr.length * p))]) : 0;

console.log(`\n${USERS} people open ${BASE}${PATHNAME} ${SPREAD === 0 ? "all at the same moment" : `arriving over ${SPREAD} s`}\n`);
const warm = await get(BASE + PATHNAME);
if (!warm.ok) { console.error(`The page does not answer (${warm.status || warm.error}). Stopping.`); process.exit(2); }

const keepAlive = setInterval(() => {}, 1000);   // keeps Node running while hundreds of requests wait
const started = performance.now();
const results = await Promise.all(Array.from({ length: USERS }, async (_, i) => {
  if (SPREAD > 0) await sleep((i / USERS) * SPREAD * 1000);
  return onePerson();
}));
clearInterval(keepAlive);
const wall = (performance.now() - started) / 1000;

const okN = results.filter(r => r.ok).length;
const times = results.map(r => r.ms).sort((a, b) => a - b);
const html = results.map(r => r.htmlMs).sort((a, b) => a - b);
const failed = results.filter(r => r.failures.length);
const slow = results.filter(r => r.failures.length === 0 && r.ms > MAX_OK_MS).length;
const filesPer = Math.round(results.reduce((a, r) => a + r.files, 0) / USERS);
const mb = results.reduce((a, r) => a + r.bytes, 0) / 1024 / 1024;

console.log(`Each person loads about ${filesPer} files (${(mb / USERS).toFixed(2)} MB). Whole test took ${wall.toFixed(1)} s, ${Math.round(USERS * filesPer / wall)} requests/s overall.\n`);
console.log(`People whose page loaded completely within ${MAX_OK_MS / 1000} s: ${okN} of ${USERS} (${Math.round(100 * okN / USERS)} %)`);
console.log(`  page and files failed for ${failed.length} people, loaded but slower than ${MAX_OK_MS / 1000} s for ${slow}`);
console.log(`Time until the page HTML arrived:   median ${pct(html, 0.5)} ms   slowest 5% ${pct(html, 0.95)} ms   slowest ${pct(html, 1)} ms`);
console.log(`Time until the whole page was ready: median ${pct(times, 0.5)} ms   slowest 5% ${pct(times, 0.95)} ms   slowest ${pct(times, 1)} ms`);
if (failed.length) {
  const kinds = {};
  for (const r of failed) for (const f of r.failures) { const k = f.split(" ")[0]; kinds[k] = (kinds[k] || 0) + 1; }
  console.log(`Failures by kind: ${JSON.stringify(kinds)}   e.g. ${failed[0].failures[0]}`);
}
console.log(okN === USERS ? "\nPASS: everyone got the full page." : `\nRESULT: ${USERS - okN} of ${USERS} people did not get a full page within ${MAX_OK_MS / 1000} s.`);
if (okN < USERS) process.exitCode = 1;
