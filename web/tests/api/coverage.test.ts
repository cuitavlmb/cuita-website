// COVERAGE GATE: every API route handler (path + HTTP method) must be exercised by at least one API test.
// A new route added to src/app/api without a test makes this fail, so new endpoints cannot go untested.
// A route is "covered" when a test file contains a call such as  get("/api/..."), post(...), put(...), patch(...), del(...),
// upload(...) or api("METHOD", "/api/...")  - or an explicit marker comment:   // covers: GET /api/some/route
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ROOT, TMP } from "../helpers/env";

const API_DIR = path.join(ROOT, "src", "app", "api");
const TESTS_DIR = path.join(ROOT, "tests");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

function walk(dir: string, out: string[] = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name === "route.ts") out.push(p);
  }
  return out;
}
function routeInfo(file: string) {
  const rel = path.relative(API_DIR, path.dirname(file)).split(path.sep).join("/");
  const src = fs.readFileSync(file, "utf8");
  const methods = METHODS.filter(m => new RegExp(`export\\s+(async\\s+)?function\\s+${m}\\b`).test(src) || new RegExp(`export\\s+const\\s+${m}\\b`).test(src));
  return { route: "/api/" + rel, methods };
}
const toRegex = (route: string) => new RegExp("^" + route.replace(/[.*+?^${}()|\\]/g, "\\$&").replace(/\\\[[^/]+?\\\]/g, "[^/]+") + "$");

// Routes intentionally not tested over HTTP, with the reason. Keep this list short.
const WAIVED: Record<string, string> = {};

function collectCalls() {
  const calls = new Set<string>();   // "METHOD /api/path-with-[param]"
  const files = fs.readdirSync(path.join(TESTS_DIR, "api")).filter(f => f.endsWith(".test.ts"));
  const callRe = /\b(get|post|put|patch|del|upload|api)\(\s*(?:["'`](GET|POST|PUT|PATCH|DELETE)["'`]\s*,\s*)?[`"'](\/api\/[^`"'?]*)/g;
  const markRe = /covers:\s*(GET|POST|PUT|PATCH|DELETE)\s+(\/api\/\S+)/g;
  const helperMethod: Record<string, string> = { get: "GET", post: "POST", put: "PUT", patch: "PATCH", del: "DELETE", upload: "POST" };
  for (const f of files) {
    if (f === "coverage.test.ts") continue;
    const src = fs.readFileSync(path.join(TESTS_DIR, "api", f), "utf8");
    for (const m of src.matchAll(callRe)) {
      const method = m[2] || helperMethod[m[1]];
      if (!method) continue;
      calls.add(`${method} ${m[3].replace(/\$\{[^}]*\}/g, "[param]")}`);
    }
    for (const m of src.matchAll(markRe)) calls.add(`${m[1]} ${m[2].replace(/\$\{[^}]*\}/g, "[param]")}`);
  }
  return calls;
}

describe("COV-RT every API route handler has an API test", () => {
  it("COV-RT-1 all route handlers (path + method) are covered", () => {
    const routes = walk(API_DIR).map(routeInfo).filter(r => r.methods.length);
    const calls = [...collectCalls()];
    const total: string[] = [], uncovered: string[] = [];
    for (const r of routes) {
      const re = toRegex(r.route);
      for (const m of r.methods) {
        const id = `${m} ${r.route}`;
        total.push(id);
        if (WAIVED[id]) continue;
        const hit = calls.some(c => {
          const [cm, cp] = c.split(" ");
          if (cm !== m) return false;
          // a test path with [param] / template parts matches a route segment of any name
          const segs = cp.split("/"), rsegs = r.route.split("/");
          if (segs.length !== rsegs.length) return false;
          return segs.every((s, i) => s === rsegs[i] || /^\[.*\]$/.test(s) && /^\[.*\]$/.test(rsegs[i]) || (/^\[.*\]$/.test(rsegs[i]) && s.length > 0 && !/^\[.*\]$/.test(s)) || (/^\[.*\]$/.test(s) && re.test(cp.replace(/\[param\]/g, "x"))) );
        });
        if (!hit) uncovered.push(id);
      }
    }
    fs.mkdirSync(TMP, { recursive: true });
    fs.writeFileSync(path.join(TMP, "coverage-routes.json"), JSON.stringify({ total: total.length, covered: total.length - uncovered.length - Object.keys(WAIVED).length, waived: Object.keys(WAIVED).length, uncovered }, null, 2));
    expect(uncovered, `API routes without a test:\n${uncovered.join("\n")}`).toEqual([]);
  });
});
