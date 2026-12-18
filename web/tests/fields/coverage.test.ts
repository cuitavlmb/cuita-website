// COVERAGE GATE for form fields: every <input>/<select>/<textarea> in the source must belong to a source file that a
// form driver (tests/fields/forms.ts) covers, or be waived there with a reason. Add a field to a form that no driver
// covers -> this fails, so a new field can never silently go untested.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { TMP } from "../helpers/env";
import { scanSourceFields } from "./inventory";
import { FORMS, WAIVED_FILES } from "./all-forms";

describe("COV-FLD every form field is covered by a form driver", () => {
  const fields = scanSourceFields();
  const covered = new Set(FORMS.flatMap(f => f.files));

  it("COV-FLD-1 the source scan finds the form fields", () => {
    expect(fields.length).toBeGreaterThan(250);
  });

  it("COV-FLD-2 every source file with form fields has a driver or a written waiver", () => {
    const files = [...new Set(fields.map(f => f.file))];
    const unmapped = files.filter(f => !covered.has(f) && !WAIVED_FILES[f]);
    const byFile = (f: string) => fields.filter(x => x.file === f).length;
    const found = fields.length;
    const registered = files.filter(f => covered.has(f)).reduce((n, f) => n + byFile(f), 0);
    const waived = files.filter(f => !covered.has(f) && WAIVED_FILES[f]).reduce((n, f) => n + byFile(f), 0);
    fs.mkdirSync(TMP, { recursive: true });
    fs.writeFileSync(path.join(TMP, "coverage-fields.json"), JSON.stringify({
      found, registered, waived, missing: unmapped.map(f => `${f} (${byFile(f)} fields)`),
      waivedFiles: Object.entries(WAIVED_FILES).map(([f, why]) => ({ file: f, fields: byFile(f), why })),
      drivers: FORMS.map(f => ({ id: f.id, title: f.title, files: f.files })),
    }, null, 2));
    expect(unmapped, `Form fields in files with no driver and no waiver:\n${unmapped.join("\n")}`).toEqual([]);
  });

  it("COV-FLD-3 every waiver still points at a file that has fields (stale waivers are removed)", () => {
    const files = new Set(fields.map(f => f.file));
    const stale = Object.keys(WAIVED_FILES).filter(f => !files.has(f));
    expect(stale, `Waivers for files without form fields: ${stale.join(", ")}`).toEqual([]);
  });

  it("COV-FLD-4 every driver file exists and has at least one field", () => {
    const files = new Set(fields.map(f => f.file));
    const bad = FORMS.flatMap(f => f.files.filter(x => !files.has(x)).map(x => `${f.id}: ${x}`));
    expect(bad, bad.join("\n")).toEqual([]);
  });
});
