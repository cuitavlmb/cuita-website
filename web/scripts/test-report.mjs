// Builds the test report from one run's raw outputs:  node scripts/test-report.mjs <reportDir>
// Writes index.html, TEST-REPORT.md and results.json into that folder, and compares with the previous run.
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) { console.error("usage: node scripts/test-report.mjs <reportDir>"); process.exit(2); }
const ROOT = process.cwd();
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const strip = s => String(s ?? "").replace(/\x1b\[[0-9;]*m/g, "");

const stagesFile = readJson(path.join(dir, "stages.json"), { stages: [], ms: 0, args: [] });
const vitest = readJson(path.join(dir, "vitest.json"));
const pw = readJson(path.join(dir, "playwright.json"));
const load = readJson(path.join(dir, "load.json"));
const covFields = readJson(path.join(ROOT, "tests", ".tmp", "coverage-fields.json"));
const covRoutes = readJson(path.join(ROOT, "tests", ".tmp", "coverage-routes.json"));
const fieldMatrix = readJson(path.join(dir, "fields-matrix.json"));   // written by the browser field crawler

// ---- collect tests ---------------------------------------------------------------------------------------
const tests = [];   // { id, title, layer, status: pass|fail|finding|resolved|skip, severity, ms, message, file, evidence[] }

function classify(title, rawStatus) {
  const isFinding = /@finding/.test(title);
  const sev = (/@sev:(critical|major|minor|info)/.exec(title) || [])[1] || (isFinding ? "major" : "");
  let status;
  if (rawStatus === "passed") status = isFinding ? "resolved" : "pass";
  else if (rawStatus === "failed") status = isFinding ? "finding" : "fail";
  else status = "skip";
  return { status, severity: sev };
}
const idOf = title => title.trim().split(/\s+/)[0].replace(/[:,]$/, "");
const layerOf = id => id.split("-")[0];
const areaOf = id => { const p = id.split("-"); return /^\d+[a-z]?$/.test(p[p.length - 1]) ? p.slice(0, -1).join("-") : p.slice(0, 2).join("-"); };

for (const f of vitest?.testResults ?? []) {
  for (const a of f.assertionResults ?? []) {
    const title = (a.fullName || a.title || "").replace(/^\s+/, "");
    // strip describe-prefix: the test title itself starts with the ID
    const own = a.title || title;
    const { status, severity } = classify(own + " " + title, a.status);
    tests.push({ id: idOf(own), title: own.replace(/@finding|@sev:\w+/g, "").trim(), layer: "unit/api", status, severity, ms: a.duration ?? 0,
      message: strip((a.failureMessages || []).join("\n")).slice(0, 2500), file: path.relative(ROOT, f.name || ""), evidence: [] });
  }
}
function walkPw(suite, file) {
  for (const s of suite.suites ?? []) walkPw(s, s.file || file);
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const r = (t.results ?? []).at(-1) ?? {};
      const raw = t.status === "expected" ? "passed" : t.status === "skipped" ? "skipped" : t.status === "flaky" ? "passed" : "failed";
      const title = spec.title;
      const { status, severity } = classify(title, raw);
      tests.push({ id: idOf(title) + (t.projectName === "mobile" ? " (mobile)" : ""), title: title.replace(/@\w+(:\w+)?/g, "").trim(), layer: "browser", status, severity, ms: r.duration ?? 0,
        message: strip(r.error?.message || (r.errors || []).map(e => e.message).join("\n")).slice(0, 2500), file: file || "",
        evidence: (r.attachments ?? []).filter(a => a.path).map(a => path.relative(dir, a.path).replace(/\\/g, "/")) });
    }
  }
}
for (const s of pw?.suites ?? []) walkPw(s, s.file);

// ---- summarise -------------------------------------------------------------------------------------------
const count = st => tests.filter(t => t.status === st).length;
const counts = { total: tests.length, pass: count("pass"), fail: count("fail"), finding: count("finding"), resolved: count("resolved"), skip: count("skip") };

const testStageNames = ["Unit + API + security tests", "Browser (end-to-end) tests"];
const stageProblems = [];
for (const s of stagesFile.stages) {
  if (s.ok) continue;
  if (testStageNames.includes(s.name)) {
    const hasOutput = s.name.startsWith("Unit") ? !!vitest : !!pw;
    if (!hasOutput) stageProblems.push(s);          // the runner crashed / never ran: no results to judge
  } else if (s.name === "Load test") continue;      // reported as a performance finding below, not a failure
  else stageProblems.push(s);
}
const perfFindings = (load?.results ?? []).filter(r => r.errors + r.timeouts + r.non2xx > 0 || r.p99 > 5000).map(r => `${r.target} at ${r.connections} simultaneous users: ${r.reqPerSec} req/s, p99 ${r.p99} ms, ${r.errors + r.timeouts} errors/timeouts, ${r.non2xx} non-2xx`);
const verdict = counts.fail === 0 && stageProblems.length === 0 ? "PASS" : "FAIL";

// ---- compare with previous run ---------------------------------------------------------------------------
const reportsRoot = path.dirname(dir);
const prevName = fs.existsSync(reportsRoot)
  ? fs.readdirSync(reportsRoot).filter(n => n !== "latest" && n !== path.basename(dir) && /^\d{4}-/.test(n) && fs.existsSync(path.join(reportsRoot, n, "results.json"))).sort().at(-1)
  : null;
const prev = prevName ? readJson(path.join(reportsRoot, prevName, "results.json")) : null;
const key = t => `${t.id}|${t.title}`;
const now = new Map(tests.map(t => [key(t), t.status]));
const before = new Map((prev?.tests ?? []).map(t => [t.key, t.status]));
const bad = s => s === "fail";
const changes = prev ? {
  previous: prevName,
  newFailures: [...now].filter(([k, s]) => bad(s) && !bad(before.get(k))).map(([k]) => k),
  fixed: [...now].filter(([k, s]) => !bad(s) && bad(before.get(k))).map(([k]) => k),
  stillFailing: [...now].filter(([k, s]) => bad(s) && bad(before.get(k))).map(([k]) => k),
  newTests: [...now].filter(([k]) => !before.has(k)).length,
} : null;

const results = { verdict, generated: new Date().toISOString(), durationMs: stagesFile.ms, counts, stages: stagesFile.stages, changes,
  tests: tests.map(t => ({ key: key(t), id: t.id, status: t.status, severity: t.severity })) };
fs.writeFileSync(path.join(dir, "results.json"), JSON.stringify(results, null, 2));

// ---- grouping --------------------------------------------------------------------------------------------
const byArea = new Map();
for (const t of tests) { const a = areaOf(t.id.replace(/ \(mobile\)$/, "")); if (!byArea.has(a)) byArea.set(a, []); byArea.get(a).push(t); }
const sevOrder = { critical: 0, major: 1, minor: 2, info: 3, "": 4 };
const findings = tests.filter(t => t.status === "finding").sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
const failures = tests.filter(t => t.status === "fail");
const sec = ms => (ms / 1000).toFixed(1) + " s";
const badge = { pass: "PASS", fail: "FAIL", finding: "FINDING", resolved: "RESOLVED", skip: "SKIP" };

// ---- Markdown --------------------------------------------------------------------------------------------
const md = [];
md.push(`# Test report - ${verdict}`, "", `Run: ${results.generated}  |  Duration: ${sec(stagesFile.ms)}  |  Command: \`npm run test:all ${(stagesFile.args || []).join(" ")}\``, "");
md.push(`| Total | Passed | Failed | Known findings | Resolved findings | Skipped |`, `|---|---|---|---|---|---|`,
  `| ${counts.total} | ${counts.pass} | ${counts.fail} | ${counts.finding} | ${counts.resolved} | ${counts.skip} |`, "");
if (changes) md.push(`## Changes since previous run (${changes.previous})`, "", `- New failures: **${changes.newFailures.length}**${changes.newFailures.length ? "\n" + changes.newFailures.map(k => `  - ${k}`).join("\n") : ""}`, `- Fixed: **${changes.fixed.length}**`, `- Still failing: **${changes.stillFailing.length}**`, `- New tests: ${changes.newTests}`, "");
md.push(`## Stages`, "", `| Stage | Result | Time | Note |`, `|---|---|---|---|`);
for (const s of stagesFile.stages) md.push(`| ${s.name} | ${s.skipped ? "skipped" : s.ok ? "OK" : "FAILED"} | ${s.ms ? sec(s.ms) : ""} | ${(s.note || "").replace(/\|/g, "/")} |`);
md.push("");
md.push(`## Failures (${failures.length})`, "");
if (!failures.length) md.push("None.", "");
for (const t of failures) md.push(`### ${t.id} - ${t.title}`, `- File: ${t.file}`, "```", t.message || "(no message)", "```", "");
md.push(`## Known findings - bugs and security gaps (${findings.length})`, "", `| Severity | ID | What is wrong (test expectation that fails today) |`, `|---|---|---|`);
for (const t of findings) md.push(`| ${(t.severity || "major").toUpperCase()} | ${t.id} | ${t.title.replace(/\|/g, "/")} |`);
md.push("");
if (covFields) md.push(`## Field coverage`, "", `${covFields.registered} of ${covFields.found} form fields in the source are in the field registry (${covFields.waived} waived with a reason, ${covFields.missing?.length ?? 0} missing).`, "");
if (fieldMatrix) {
  md.push(`## Form field matrix (every field found on the live page was exercised)`, "", `| Form | Fields | Checks | Hard failures | Rule violations |`, `|---|---|---|---|---|`);
  for (const [id, v] of Object.entries(fieldMatrix)) md.push(`| ${id} ${v.title} | ${v.fields} | ${v.checks} | ${v.failedHard} | ${v.failedRules} |`);
  md.push("");
}
if (covFields?.waivedFiles?.length) {
  md.push(`### Form files not yet driven by the field crawler (${covFields.waivedFiles.reduce((n, w) => n + w.fields, 0)} fields)`, "");
  for (const w of covFields.waivedFiles) md.push(`- ${w.file} (${w.fields} fields): ${w.why}`);
  md.push("");
}
if (covRoutes) md.push(`## API route coverage`, "", `${covRoutes.covered} of ${covRoutes.total} route handlers (path + method) are exercised by an API test.${covRoutes.uncovered?.length ? "\n\nNot covered:\n" + covRoutes.uncovered.map(r => `- ${r}`).join("\n") : ""}`, "");
if (load) { if (perfFindings.length) md.push(`## Performance findings`, "", ...perfFindings.map(p => `- ${p}`), "");
if (load) md.push(`## Load test`, "", `| Target | Connections | Req/s | p50 ms | p99 ms | Errors | Non-2xx |`, `|---|---|---|---|---|---|---|`);
  for (const r of load.results) md.push(`| ${r.target} | ${r.connections} | ${r.reqPerSec} | ${r.p50} | ${r.p99} | ${r.errors + r.timeouts} | ${r.non2xx} |`); md.push(""); }
md.push(`## Results by area`, "");
for (const [area, list] of [...byArea].sort()) {
  md.push(`### ${area} (${list.filter(t => t.status === "pass" || t.status === "resolved").length}/${list.length} ok)`, "");
  for (const t of list) md.push(`- ${badge[t.status]} \`${t.id}\` ${t.title}`);
  md.push("");
}
fs.writeFileSync(path.join(dir, "TEST-REPORT.md"), md.join("\n"));

// ---- HTML ------------------------------------------------------------------------------------------------
const color = { pass: "#15803d", fail: "#b91c1c", finding: "#b45309", resolved: "#0e7490", skip: "#6b7280" };
const row = t => `<tr><td><span class="b" style="background:${color[t.status]}">${badge[t.status]}</span></td><td class="m">${esc(t.id)}</td><td>${esc(t.title)}${t.severity ? ` <span class="sev">${esc(t.severity)}</span>` : ""}</td><td class="r">${t.ms ? Math.round(t.ms) + " ms" : ""}</td></tr>`
  + (t.message && (t.status === "fail" || t.status === "finding") ? `<tr class="d"><td></td><td colspan="3"><pre>${esc(t.message)}</pre>${t.evidence.map(e => `<a href="${esc(e)}">${esc(path.basename(e))}</a> `).join("")}</td></tr>` : "");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test report - ${verdict}</title>
<style>
:root{--bg:#f8fafc;--fg:#0f172a;--card:#fff;--line:#e2e8f0;--muted:#64748b}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--fg:#e2e8f0;--card:#111a2e;--line:#243049;--muted:#94a3b8}}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,Segoe UI,Arial,sans-serif;padding:24px;max-width:1200px;margin:auto}
h1{margin:0 0 4px}h2{margin:28px 0 8px;font-size:18px}.v{display:inline-block;padding:4px 14px;border-radius:8px;color:#fff;font-weight:800;background:${verdict === "PASS" ? "#15803d" : "#b91c1c"}}
.cards{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}.c{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 16px;min-width:110px}.c b{font-size:22px;display:block}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden}td,th{padding:6px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}
.b{color:#fff;font-size:11px;font-weight:700;padding:2px 7px;border-radius:5px}.m{font-family:ui-monospace,Consolas,monospace;font-size:12px;white-space:nowrap}.r{color:var(--muted);text-align:right;white-space:nowrap}
.sev{font-size:11px;text-transform:uppercase;color:#b45309;font-weight:700}pre{white-space:pre-wrap;margin:0;font-size:12px;color:var(--muted);max-height:260px;overflow:auto}
details{margin:8px 0;background:var(--card);border:1px solid var(--line);border-radius:10px}summary{cursor:pointer;padding:8px 12px;font-weight:600}.muted{color:var(--muted)}
tr.d td{background:rgba(185,28,28,.05)}.ok{color:#15803d;font-weight:700}.no{color:#b91c1c;font-weight:700}
</style></head><body>
<h1>School app - test report <span class="v">${verdict}</span></h1>
<div class="muted">${esc(results.generated)} &middot; ${sec(stagesFile.ms)} &middot; <code>npm run test:all ${esc((stagesFile.args || []).join(" "))}</code></div>
<div class="cards">${[["Total", counts.total], ["Passed", counts.pass], ["Failed", counts.fail], ["Known findings", counts.finding], ["Resolved findings", counts.resolved], ["Skipped", counts.skip]].map(([l, n]) => `<div class="c"><b>${n}</b>${l}</div>`).join("")}</div>
${changes ? `<h2>Since previous run (${esc(changes.previous)})</h2><div class="cards"><div class="c"><b>${changes.newFailures.length}</b>new failures</div><div class="c"><b>${changes.fixed.length}</b>fixed</div><div class="c"><b>${changes.stillFailing.length}</b>still failing</div><div class="c"><b>${changes.newTests}</b>new tests</div></div>${changes.newFailures.length ? `<pre>${esc(changes.newFailures.join("\n"))}</pre>` : ""}` : `<p class="muted">No previous run to compare with.</p>`}
<h2>Stages</h2><table><tr><th>Stage</th><th>Result</th><th>Time</th><th>Note</th></tr>${stagesFile.stages.map(s => `<tr><td>${esc(s.name)}</td><td class="${s.skipped ? "muted" : s.ok ? "ok" : "no"}">${s.skipped ? "skipped" : s.ok ? "OK" : "FAILED"}</td><td class="r">${s.ms ? sec(s.ms) : ""}</td><td>${esc(s.note || "")}</td></tr>`).join("")}</table>
<h2>Failures (${failures.length})</h2>${failures.length ? `<table>${failures.map(row).join("")}</table>` : `<p class="ok">None.</p>`}
<h2>Known findings - bugs and security gaps (${findings.length})</h2><p class="muted">These tests describe how the app <i>should</i> behave and fail today. They do not turn the run red; when one starts passing it moves to "Resolved".</p>
${findings.length ? `<table>${findings.map(row).join("")}</table>` : `<p class="ok">None.</p>`}
${covFields ? `<h2>Field coverage</h2><p><b>${covFields.registered}</b> of <b>${covFields.found}</b> form fields in the source are in the field registry (${covFields.waived} waived, <span class="${covFields.missing?.length ? "no" : "ok"}">${covFields.missing?.length ?? 0} missing</span>).</p>${covFields.missing?.length ? `<pre>${esc(covFields.missing.join("\n"))}</pre>` : ""}` : ""}
${fieldMatrix ? `<h2>Form field matrix</h2><p class="muted">Every field found on the live page was exercised (length limits, digits only, ranges, Unicode, HTML/script/SQL text, selects, checkboxes, dates, e-mail).</p><table><tr><th>Form</th><th>Fields</th><th>Checks</th><th>Hard failures</th><th>Rule violations</th></tr>${Object.entries(fieldMatrix).map(([id, v]) => `<tr><td>${esc(id)} ${esc(v.title)}</td><td>${v.fields}</td><td>${v.checks}</td><td class="${v.failedHard ? "no" : ""}">${v.failedHard}</td><td class="${v.failedRules ? "no" : ""}">${v.failedRules}</td></tr>`).join("")}</table>` : ""}
${covFields?.waivedFiles?.length ? `<details><summary>${covFields.waivedFiles.reduce((n, w) => n + w.fields, 0)} fields in ${covFields.waivedFiles.length} files are not yet driven by the field crawler</summary><table>${covFields.waivedFiles.map(w => `<tr><td class="m">${esc(w.file)}</td><td>${w.fields}</td><td>${esc(w.why)}</td></tr>`).join("")}</table></details>` : ""}
${covRoutes ? `<h2>API route coverage</h2><p><b>${covRoutes.covered}</b> of <b>${covRoutes.total}</b> route handlers (path + method) are exercised by an API test.</p>${covRoutes.uncovered?.length ? `<details><summary>${covRoutes.uncovered.length} not covered</summary><pre>${esc(covRoutes.uncovered.join("\n"))}</pre></details>` : ""}` : ""}
${perfFindings.length ? `<h2>Performance findings</h2><ul>${perfFindings.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
${load ? `<h2>Load test</h2><table><tr><th>Target</th><th>Connections</th><th>Req/s</th><th>p50 ms</th><th>p99 ms</th><th>Errors</th><th>Non-2xx</th></tr>${load.results.map(r => `<tr><td>${esc(r.target)}</td><td>${r.connections}</td><td>${r.reqPerSec}</td><td>${r.p50}</td><td>${r.p99}</td><td class="${r.errors + r.timeouts ? "no" : ""}">${r.errors + r.timeouts}</td><td class="${r.non2xx ? "no" : ""}">${r.non2xx}</td></tr>`).join("")}</table>` : ""}
<h2>All results by area</h2>
${[...byArea].sort().map(([area, list]) => `<details${list.some(t => t.status === "fail") ? " open" : ""}><summary>${esc(area)} &mdash; ${list.filter(t => t.status === "pass" || t.status === "resolved").length}/${list.length} ok</summary><table>${list.map(row).join("")}</table></details>`).join("")}
</body></html>`;
fs.writeFileSync(path.join(dir, "index.html"), html);
console.log(`Report written: ${dir}`);
