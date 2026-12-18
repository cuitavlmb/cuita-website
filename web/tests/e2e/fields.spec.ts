// FIELD MATRIX: for every form driver, open the form, find every field on the page and run the field checks on all of
// them (length limits, phone/number rules, Unicode, HTML/script/SQL text, selects, checkboxes, dates, e-mail, password).
//   FLD-xxx-1  hard checks   - page stays healthy (no crash, no script executed from a field value), every select option
//                              selectable, checkboxes toggle. Must pass.
//   FLD-xxx-2  rule checks   - the app limits what can be typed (max length, digits only, ranges, e-mail format, Kannada kept).
//                              Violations are reported as findings with the exact field names.
import { test, expect } from "@playwright/test";
import { FORMS } from "../fields/all-forms";
import { bootstrapPortal } from "../fields/portals";
import { describeFields, exerciseField, type FieldResult } from "../fields/crawler";
import { trackIssues, appendJson } from "./helpers";

for (const form of FORMS) {
  test.describe.serial(`${form.id} ${form.title}`, () => {
    let results: FieldResult[] = [];
    let fieldCount = 0;

    test(`${form.id}-1 ${form.title}: every field works and nothing breaks`, async ({ page }) => {
      test.setTimeout(600_000);   // big forms (60+ fields) are crawled field by field
      const issues = trackIssues(page);
      await bootstrapPortal(page, form.portal);
      await form.open(page);
      const container = form.container(page);
      await expect(container).toBeVisible({ timeout: 15_000 });
      const fields = await describeFields(container);
      fieldCount = fields.length;
      expect(fields.length, "no fields were found in this form").toBeGreaterThan(0);
      for (const f of [...fields.filter(x => x.tag !== "select"), ...fields.filter(x => x.tag === "select")]) {   // selects last: changing one can re-render the form
        const t0 = Date.now();
        results.push(...await exerciseField(page, container, f, issues.pageErrors));
        if (process.env.FIELD_LOG) console.log(`  [${form.id}] #${f.index} ${f.type} "${f.label}" ${Date.now() - t0} ms`);
      }
      appendJson("fields-matrix.json", form.id, {
        title: form.title, fields: fields.length, checks: results.length,
        failedHard: results.filter(r => !r.ok && r.severity === "major").length,
        failedRules: results.filter(r => !r.ok && r.severity === "minor").length,
        fieldList: fields.map(f => ({ label: f.label || f.placeholder || f.type, type: f.type, maxLength: f.maxLength, required: f.required })),
      });
      const hard = results.filter(r => !r.ok && r.severity !== "minor" && r.severity !== "info");
      expect(issues.pageErrors, `JavaScript errors while using the form: ${issues.pageErrors.join(" | ")}`).toEqual([]);
      expect(hard.map(r => `${r.field}: ${r.check} - ${r.detail ?? ""}`), `${fields.length} fields, ${results.length} checks`).toEqual([]);
      expect(issues.badApi, `server errors: ${issues.badApi.join(", ")}`).toEqual([]);
      if (form.close) await form.close(page);
    });

    test(`${form.id}-2 ${form.title}: input rules (length, digits, ranges, e-mail, Unicode) @finding @sev:minor`, async () => {
      test.skip(results.length === 0, "form could not be opened in the previous test");
      const broken = results.filter(r => !r.ok && r.severity === "minor");
      expect(broken.map(r => `${r.field}: ${r.check} (${r.detail ?? ""})`), `${fieldCount} fields checked`).toEqual([]);
    });
  });
}
