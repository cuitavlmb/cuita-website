// Smoke test for the Postgres -> SQLite migration. Hits every API route the app
// exposes against a running dev server (npm run dev) and checks for two failure
// classes specific to this migration:
//   1. Non-2xx / non-JSON responses (route crashed against SQLite syntax).
//   2. "Unparsed JSON" fields: a string value that still looks like a JSON array/
//      object (starts with '[' or '{') — this is the exact bug class hit during
//      manual testing (e.g. fee_edits coming back as a string instead of an array
//      because a route forgot to JSON.parse() a TEXT column read from SQLite).
//
// Usage: node scripts/smoke-test-routes.mjs [baseUrl]
// (assumes `npm run dev` is already running, default baseUrl http://localhost:3000)

const BASE = process.argv[2] || "http://localhost:3000";

// Known seed data from the migrated DB (see project memory / migrate-to-sqlite output).
const TEACHER_ID = "TCH010";
const PARENT_PHONE = "9108957783";

const routes = [
  // super-admin
  "/api/super-admin/students",
  "/api/super-admin/teachers",
  "/api/super-admin/staff",
  "/api/super-admin/routes",
  "/api/super-admin/schools",
  "/api/super-admin/classes",
  "/api/super-admin/subjects",
  "/api/super-admin/dashboard-stats",
  "/api/super-admin/attendance",
  "/api/super-admin/exam-marks",
  "/api/super-admin/exam-timetables",
  "/api/super-admin/fee-structure",
  "/api/super-admin/fee-collections",
  "/api/super-admin/expenditures",
  "/api/super-admin/expenditure-categories",
  "/api/super-admin/events",
  "/api/super-admin/event-types",
  "/api/super-admin/leaves",
  "/api/super-admin/leave-types",
  "/api/super-admin/exam-types",
  "/api/super-admin/staff-roles",
  "/api/super-admin/payment-modes",
  "/api/super-admin/upi-accounts",
  "/api/super-admin/system-settings",
  // teacher
  `/api/teacher/students?teacherId=${TEACHER_ID}`,
  `/api/teacher/me?teacherId=10`, // teacher/me looks up by numeric DB id, not teacher_id code
  // parent
  `/api/parent/students?phone=${PARENT_PHONE}`,
];

function findUnparsedJsonStrings(obj, path = "$") {
  const issues = [];
  if (obj === null || obj === undefined) return issues;
  if (typeof obj === "string") {
    const t = obj.trim();
    if ((t.startsWith("[") && t.endsWith("]")) || (t.startsWith("{") && t.endsWith("}"))) {
      // Looks like an unparsed JSON string left over from SQLite TEXT column.
      issues.push(`${path}: looks like unparsed JSON: ${t.slice(0, 80)}${t.length > 80 ? "..." : ""}`);
    }
    return issues;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => issues.push(...findUnparsedJsonStrings(item, `${path}[${i}]`)));
    return issues;
  }
  if (typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      issues.push(...findUnparsedJsonStrings(v, `${path}.${k}`));
    }
  }
  return issues;
}

let failures = 0;
let warnings = 0;

for (const route of routes) {
  const url = BASE + route;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      console.log(`FAIL  ${route} -> HTTP ${res.status}, non-JSON response: ${text.slice(0, 150)}`);
      failures++;
      continue;
    }
    if (!res.ok || json?.error) {
      console.log(`FAIL  ${route} -> HTTP ${res.status}${json?.error ? `, error: ${json.error}` : ""}`);
      failures++;
      continue;
    }
    // Only check the first couple of array items per top-level key to keep output readable.
    const trimmed = {};
    for (const [k, v] of Object.entries(json)) {
      trimmed[k] = Array.isArray(v) ? v.slice(0, 3) : v;
    }
    const issues = findUnparsedJsonStrings(trimmed);
    if (issues.length > 0) {
      console.log(`WARN  ${route} -> ${issues.length} unparsed-JSON field(s):`);
      for (const issue of issues.slice(0, 5)) console.log(`        ${issue}`);
      warnings++;
    } else {
      console.log(`OK    ${route}`);
    }
  } catch (e) {
    console.log(`FAIL  ${route} -> ${e.message}`);
    failures++;
  }
}

console.log(`\n${routes.length} routes checked: ${routes.length - failures - warnings} OK, ${warnings} warnings, ${failures} failures.`);
process.exit(failures > 0 ? 1 : 0);
