// A component declared inside another component is a new component on every render: React throws the old one away, so any
// text box inside it loses the cursor after each key press. This guard fails if such a declaration comes back.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

function tsxFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? tsxFiles(p) : e.name.endsWith(".tsx") ? [p] : [];
  });
}

// an indented "const Name = (...) =>" or "function Name(...) {" with a capital first letter
const INLINE_COMPONENT = /^\s{2,}(?:const\s+[A-Z][A-Za-z0-9]*\s*=\s*(?:\([^)]*\)|[A-Za-z]+)\s*(?::\s*[\w.<>\[\]| ]+)?\s*=>|function\s+[A-Z][A-Za-z0-9]*\s*\()/;

describe("UT-FOC no components declared inside other components", () => {
  it("UT-FOC-1 every component is declared at the top level of its file", () => {
    const root = path.join(process.cwd(), "src");
    const bad: string[] = [];
    for (const f of tsxFiles(root)) {
      fs.readFileSync(f, "utf8").split(/\r?\n/).forEach((line, i) => {
        if (INLINE_COMPONENT.test(line)) bad.push(`${path.relative(process.cwd(), f)}:${i + 1}  ${line.trim().slice(0, 80)}`);
      });
    }
    expect(bad, `Components declared inside another component (use a render function or move them out):\n${bad.join("\n")}`).toEqual([]);
  });
});
