// E2E-STU: the student lifecycle through the real screens - validation, add, search, profile, deactivate, delete -
// with the database checked at every step.
import { test, expect, type Page, type Locator } from "@playwright/test";
import { one, count } from "../helpers/db";
import { uniq, uiName, phone, cleanupTestData } from "../helpers/fixtures";
import { trackIssues, openSuperAdmin } from "./helpers";
import { nav, modal } from "../fields/forms";

test.describe.configure({ mode: "serial" });
test.afterAll(() => cleanupTestData());

const byLabel = (scope: Locator, label: string) =>
  scope.locator(`xpath=.//label[contains(normalize-space(.), "${label}")]/following::*[self::input or self::select or self::textarea][1]`).first();

const confirmDialog = async (page: Page) => {
  await page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(confirm|ok|yes|save|delete|deactivate|mark|apply|continue|proceed)/i }).first().click();
};

const name = uiName("UiStu");
const adm = uniq("ADM");
const fatherPhone = phone();
let studentDbId = 0;

async function openAddStudent(page: Page) {
  await openSuperAdmin(page);
  await nav(page, "Students");
  await page.getByRole("button", { name: "Add Student" }).first().click();
  return modal(page);
}
async function fillRequired(m: Locator, over: { name?: string; phone?: string; adm?: string } = {}) {
  await byLabel(m, "Student Name").fill(over.name ?? name);
  await byLabel(m, "Father's Name").fill("ZZTEST Father");
  await byLabel(m, "Class").selectOption({ label: "Class 1" });
  await byLabel(m, "Section").selectOption({ index: 1 });
  await byLabel(m, "Student Type").selectOption({ index: 1 });   // enabled once class and section are chosen
  await byLabel(m, "DOB").fill("2019-06-15");
  await byLabel(m, "Date of Admission").fill("2025-06-02");
  await byLabel(m, "Gender").selectOption({ index: 1 });
  await byLabel(m, "Father's Phone").fill(over.phone ?? fatherPhone);
  if (over.adm) await byLabel(m, "Admission Number").fill(over.adm);
}

test.describe("E2E-STU add student", () => {
  test("E2E-STU-1 submitting the empty form adds nothing and shows what is missing", async ({ page }) => {
    const issues = trackIssues(page);
    const m = await openAddStudent(page);
    const before = count("students");
    await m.getByRole("button", { name: "Add Student" }).click();
    await page.waitForTimeout(800);
    await expect(modal(page)).toBeVisible();                       // still open
    expect(count("students")).toBe(before);
    expect(await m.locator(":invalid").count(), "required fields are marked invalid by the browser").toBeGreaterThan(3);   // the browser shows its own "please fill this field" bubble
    expect(issues.pageErrors).toEqual([]);
  });

  test("E2E-STU-2 a father's phone number with fewer than 10 digits is refused", async ({ page }) => {
    const m = await openAddStudent(page);
    await fillRequired(m, { name: uiName("ShortPhone"), phone: "98765" });
    const before = count("students");
    await m.getByRole("button", { name: "Add Student" }).click();
    await page.waitForTimeout(1000);
    expect(count("students")).toBe(before);
    await expect(modal(page)).toBeVisible();
  });

  test("E2E-STU-3 a valid student is saved: it appears in the list and every entered value is in the database", async ({ page }) => {
    const issues = trackIssues(page);
    const m = await openAddStudent(page);
    await fillRequired(m, { adm });
    await byLabel(m, "Roll Number").fill("ZZ-77");
    await byLabel(m, "Mother's Name").fill("ZZTEST Mother");
    await m.getByRole("button", { name: "Add Student" }).click();
    if (await page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(confirm|yes|ok)/i }).count()) await confirmDialog(page);
    await expect.poll(() => one("SELECT id FROM students WHERE name = ?", name)?.id, { timeout: 20_000 }).toBeTruthy();
    const row = one("SELECT * FROM students WHERE name = ?", name)!;
    studentDbId = row.id;
    expect(row).toMatchObject({ class: "1", dob: "2019-06-15", father_phone: fatherPhone, admission_number: adm, roll_no: "ZZ-77", mother_name: "ZZTEST Mother", is_active: 1 });
    expect(row.student_id).toBe(`STU-${String(row.id).padStart(5, "0")}`);
    expect(issues.pageErrors).toEqual([]);
    expect(issues.badApi).toEqual([]);
  });

  test("E2E-STU-4 a second student with the same admission number is refused with a readable message", async ({ page }) => {
    const m = await openAddStudent(page);
    await fillRequired(m, { name: uiName("Dup"), phone: phone(), adm });
    await m.getByRole("button", { name: "Add Student" }).click();
    if (await page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(confirm|yes|ok)/i }).count()) await confirmDialog(page);
    await expect(page.getByText(/already exists/i).first()).toBeVisible({ timeout: 15_000 });
    expect(count("students", "admission_number = ?", adm)).toBe(1);
  });
});

test.describe("E2E-STU find, view, deactivate, delete", () => {
  const listRow = (page: Page) => page.locator("main").locator("tr, div").filter({ hasText: name }).filter({ has: page.getByRole("button", { name: "View" }) }).last();

  test("E2E-STU-5 search finds the student by name and by admission number, and not-matching text finds nothing", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Students");
    const search = page.getByPlaceholder(/Search by name/);
    await search.fill(name);
    await expect(listRow(page)).toBeVisible();
    await search.fill(adm);
    await expect(listRow(page)).toBeVisible();
    await search.fill("zzzz-no-such-student-zzzz");
    await expect(page.getByText(name)).toHaveCount(0);
  });

  test("E2E-STU-6 the profile opens with the student's data and its tabs", async ({ page }) => {
    const issues = trackIssues(page);
    await openSuperAdmin(page);
    await nav(page, "Students");
    await page.getByPlaceholder(/Search by name/).fill(name);
    await listRow(page).getByRole("button", { name: "View" }).click();
    await expect(page.getByText(name).first()).toBeVisible({ timeout: 15_000 });
    const tabBtn = (t: string) => page.locator("main").getByRole("button", { name: new RegExp(`^\s*${t}`, "i") }).first();
    for (const tab of ["Profile", "Fee", "Marks", "Attendance", "Documents"]) await expect(tabBtn(tab), `${tab} tab`).toBeVisible();
    for (const tab of ["Fee", "Marks", "Attendance", "Documents", "Profile"]) {
      await tabBtn(tab).click();
      await page.waitForTimeout(500);
    }
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
    expect(issues.badApi).toEqual([]);
  });

  test("E2E-STU-7 Mark Inactive moves the student to the Inactive list (and the database)", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Students");
    await page.getByPlaceholder(/Search by name/).fill(name);
    await listRow(page).getByRole("button", { name: "Mark Inactive" }).click();
    await confirmDialog(page);
    await expect.poll(() => one("SELECT is_active FROM students WHERE id = ?", studentDbId)?.is_active, { timeout: 15_000 }).toBe(0);
    await page.getByRole("button", { name: "Inactive Students" }).first().click();
    await page.getByPlaceholder(/Search/).first().fill(name).catch(() => {});
    await expect(page.getByText(name).first()).toBeVisible();
  });

  test("E2E-STU-8 Delete Permanently removes the inactive student, with a cancel path that keeps it", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Students");
    await page.getByRole("button", { name: "Inactive Students" }).first().click();
    await page.waitForTimeout(800);
    const row = page.locator("main").locator("tr, div").filter({ hasText: name }).filter({ has: page.getByRole("button", { name: /Delete/i }) }).last();
    await row.getByRole("button", { name: /Delete/i }).click();
    await page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(cancel|no)/i }).first().click();
    expect(count("students", "id = ?", studentDbId)).toBe(1);
    await row.getByRole("button", { name: /Delete/i }).click();
    await confirmDialog(page);
    await expect.poll(() => count("students", "id = ?", studentDbId), { timeout: 15_000 }).toBe(0);
  });
});

test.describe("E2E-STU values shown as text", () => {
  test("E2E-STU-9 HTML typed into a student's name is cleaned (no < > = quotes) and nothing runs", async ({ page }) => {
    const issues = trackIssues(page);
    const evil = `${uiName("Xss")}<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>`;
    const m = await openAddStudent(page);
    const box = byLabel(m, "Student Name");
    await box.fill(evil);
    const kept = await box.inputValue();
    expect(kept, "markup characters are removed from the name").not.toMatch(/[<>"=]/);
    expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
    expect(issues.pageErrors).toEqual([]);
  });
});
