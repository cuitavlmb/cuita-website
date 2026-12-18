import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// The values that used to be typed into many files live in src/config/. This test fails when one of them is typed again elsewhere.
const SRC = path.join(__dirname, "../../src");
const ALLOWED = [/[\\/]config[\\/]/];   // config files (and the seed of the default site text)
const FORBIDDEN: { re: RegExp; why: string }[] = [
  { re: /["'`]20\d\d-\d\d["'`]/, why: "an academic year typed in code (use academicYearLabel() from config/school.config.ts)" },
  { re: /@2026/, why: "a default password" },
  { re: /cms@123/, why: "a shipped password" },
  { re: /["']CUITA School["']/, why: "the school name typed in code (use SCHOOL.shortName)" },
  { re: /9110258028|9110258028/, why: "the school phone typed in code (use SCHOOL.phones)" },
  { re: /toISOString\(\)\.split\(["']T["']\)\[0\]/, why: "a date in UTC (use schoolDate() so the day is the school's day)" },
];

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("UNIT-CFG values live in config/school.config.ts", () => {
  it("UNIT-CFG-1 no file outside config types the school's values again", () => {
    const hits: string[] = [];
    for (const f of walk(SRC)) {
      if (ALLOWED.some(a => a.test(f))) continue;
      const lines = fs.readFileSync(f, "utf8").split(/\r?\n/);
      lines.forEach((l, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;   // comments
        for (const r of FORBIDDEN) if (r.re.test(l)) hits.push(`${path.relative(SRC, f)}:${i + 1}  ${r.why}`);
      });
    }
    expect(hits, hits.join("\n")).toEqual([]);
  });
});
