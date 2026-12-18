import { signIn } from "./helpers";
import { teacherSession, contentSession } from "../helpers/session";
// E2E-PPL: teacher and staff management, certificates (PDF), the content manager, the teacher portal's own marks/attendance/
// homework entry, and accessibility scans of the main pages.
import { test, expect, type Page, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import { post, patch } from "../helpers/api";
import { makeStudent, makeTeacher, makeTimetable, uiName, phone, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";
import { trackIssues, openSuperAdmin, confirmIfAsked } from "./helpers";
import { nav } from "../fields/forms";

test.afterAll(() => cleanupTestData());

const byLabel = (scope: Locator, label: string) =>
  scope.locator(`xpath=.//label[contains(normalize-space(.), "${label}")]/following::*[self::input or self::select or self::textarea][1]`).first();
const pdfPages = (bytes: Buffer) => (bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
const letters = () => Date.now().toString(36).replace(/\d/g, "k");

test.describe("E2E-TCHM teacher management", () => {
  test("E2E-TCHM-1 a teacher can be added with subjects and classes, edited, and deleted", async ({ page }) => {
    test.setTimeout(240_000);
    const issues = trackIssues(page);
    const name = uiName("Tchr");
    await openSuperAdmin(page);
    await nav(page, "Teachers");
    await page.getByRole("button", { name: "Add Teacher" }).first().click();
    const m = page.locator(".fixed.inset-0").last();
    await byLabel(m, "Full Name").fill(name);
    await byLabel(m, "Qualification").fill("MA BEd");
    await byLabel(m, "Phone").fill(phone());
    await byLabel(m, "Email").fill("zz@example.com");
    await byLabel(m, "Experience").fill("4");
    await byLabel(m, "Joining Date").fill("2024-06-03");
    await byLabel(m, "Monthly Salary").fill("21000");
    await byLabel(m, "Address").fill("ZZTEST address");
    await m.getByRole("button", { name: /Select subject/ }).click();
    await page.getByRole("checkbox").first().check();
    await m.getByRole("button", { name: /Select class\(es\)/ }).click({ force: true }).catch(() => {});
    await page.getByRole("checkbox").first().check().catch(() => {});
    await m.getByText("Add New Teacher").click({ force: true }).catch(() => {});      // close any open picker
    await m.getByRole("button", { name: "Add Teacher" }).last().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT id FROM teachers WHERE name = ?", name)?.id, { timeout: 25_000 }).toBeTruthy();
    const t = one("SELECT * FROM teachers WHERE name = ?", name)!;
    expect(t).toMatchObject({ qualification: "MA BEd", experience: 4, salary: 21000, address: "ZZTEST address" });
    expect(t.teacher_id).toBe(`TCH-${String(t.id).padStart(5, "0")}`);
    expect(count("teacher_subjects", "teacher_id = ?", t.id)).toBeGreaterThanOrEqual(1);

    // edit
    await page.getByPlaceholder(/Search name/).fill(name);
    await page.getByRole("button", { name: "Edit" }).first().click();
    const e = page.locator(".fixed.inset-0").last();
    await byLabel(e, "Qualification").fill("MSc BEd");
    await e.getByRole("button", { name: /^Update/ }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT qualification FROM teachers WHERE id = ?", t.id)?.qualification, { timeout: 20_000 }).toBe("MSc BEd");

    // delete
    await page.getByRole("button", { name: "Delete" }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => count("teachers", "id = ?", t.id), { timeout: 20_000 }).toBe(0);
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
  });

  test("E2E-TCHM-2 the teacher form blocks a 9-digit phone number and an empty form", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Teachers");
    await page.getByRole("button", { name: "Add Teacher" }).first().click();
    const m = page.locator(".fixed.inset-0").last();
    const before = count("teachers");
    await m.getByRole("button", { name: "Add Teacher" }).last().click();
    await page.waitForTimeout(800);
    expect(count("teachers")).toBe(before);
    await byLabel(m, "Full Name").fill(uiName("Short"));
    await byLabel(m, "Phone").fill("98765");
    await m.getByRole("button", { name: "Add Teacher" }).last().click();
    await confirmIfAsked(page);
    await page.waitForTimeout(1200);
    expect(count("teachers")).toBe(before);
  });
});

test.describe("E2E-STFM staff management", () => {
  test("E2E-STFM-1 an accountant can be added (login created), edited and deleted", async ({ page }) => {
    test.setTimeout(240_000);
    const name = uiName("Staffer");
    await openSuperAdmin(page);
    await nav(page, "Staffs");
    await page.getByRole("button", { name: "Add Staff" }).first().click();
    const m = page.locator(".fixed.inset-0").last();
    await byLabel(m, "Full Name").fill(name);
    await byLabel(m, "Phone").fill(phone());
    await byLabel(m, "Role").selectOption({ label: "Accountant" });
    await byLabel(m, "Joining Date").fill("2024-07-01");
    await byLabel(m, "Monthly Salary").fill("18000");
    await byLabel(m, "Address").fill("ZZTEST staff address");
    await m.getByRole("button", { name: "Add Staff" }).last().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT id FROM staff WHERE name = ?", name)?.id, { timeout: 25_000 }).toBeTruthy();
    const s = one("SELECT * FROM staff WHERE name = ?", name)!;
    expect(s).toMatchObject({ role: "Accountant", salary: 18000 });
    await expect.poll(() => count("admin_logins", "staff_id = ?", s.id), { timeout: 15_000, message: "an accountant gets a login automatically" }).toBe(1);

    await page.getByPlaceholder(/Search name/).fill(name);
    await page.getByRole("button", { name: /Edit/ }).first().click();
    const e = page.locator(".fixed.inset-0").last();
    await byLabel(e, "Monthly Salary").fill("19500");
    await e.getByRole("button", { name: /^Update|^Save/ }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT salary FROM staff WHERE id = ?", s.id)?.salary, { timeout: 20_000 }).toBe(19500);

    await page.getByRole("button", { name: /Delete/ }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => count("staff", "id = ?", s.id), { timeout: 20_000 }).toBe(0);
  });
});

test.describe("E2E-DOC certificates", () => {
  test("E2E-DOC-1 the study certificate and the Kannada drudikarana download as one-page PDFs", async ({ page }) => {
    test.setTimeout(300_000);
    const s = await makeStudent({ class: "1", section: "A", name: uiName("Cert"), dob: "2019-06-15", fatherName: "ZZTEST Father" });
    await openSuperAdmin(page);
    await nav(page, "Students");
    await page.getByPlaceholder(/Search by name/).fill(s.name);
    const row = page.locator("main").locator("tr, div").filter({ hasText: s.name }).filter({ has: page.getByRole("button", { name: "View" }) }).last();
    await row.getByRole("button", { name: "View" }).click();
    await page.locator("main").getByRole("button", { name: /^\s*Documents/i }).first().click();
    await page.waitForTimeout(1500);
    const downloads = page.locator("main").getByRole("button", { name: "Download", exact: true });
    expect(await downloads.count(), "certificate download buttons").toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 2; i++) {
      const [d] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), downloads.nth(i).click()]);
      const bytes = fs.readFileSync((await d.path())!);
      expect(bytes.subarray(0, 4).toString(), `document ${i + 1}`).toBe("%PDF");
      expect(pdfPages(bytes), `document ${i + 1} pages`).toBe(1);
    }
    const previews = page.locator("main").getByRole("button", { name: "Preview" });
    await previews.first().click();
    await expect(page.locator(".fixed.inset-0 img, .fixed.inset-0 canvas").first()).toBeVisible({ timeout: 40_000 });
  });
});

test.describe("E2E-DOC2 Kannada government certificates", () => {
  test("E2E-DOC-2 Namune-2 and Annexure-C ask for the missing details first, then download as one-page PDFs", async ({ page }) => {
    test.setTimeout(300_000);
    const s = await makeStudent({ class: "1", section: "A", name: uiName("Cert2"), dob: "2019-06-15", fatherName: "ZZTEST Father", gender: "Male" });
    await openSuperAdmin(page);
    await nav(page, "Students");
    await page.getByPlaceholder(/Search by name/).fill(s.name);
    const row = page.locator("main").locator("tr, div").filter({ hasText: s.name }).filter({ has: page.getByRole("button", { name: "View" }) }).last();
    await row.getByRole("button", { name: "View" }).click();
    await page.locator("main").getByRole("button", { name: /^\s*Documents/i }).first().click();
    await page.waitForTimeout(1500);
    // Both cards have Edit, like the Drudikarana and Study Certificate cards: the Kannada name and address, prefilled with a suggestion
    for (const title of ["Rural Candidate Study Certificate", "Article 371\\(J\\)"]) {
      const c = page.locator("main div").filter({ hasText: new RegExp(title) }).filter({ has: page.getByRole("button", { name: "Edit" }) }).last();
      await expect(c.getByRole("button", { name: "Edit" })).toBeVisible();
    }
    const rural = page.locator("main div").filter({ hasText: /Rural Candidate Study Certificate/ }).filter({ has: page.getByRole("button", { name: "Edit" }) }).last();
    await rural.getByRole("button", { name: "Edit" }).click();
    const kd = page.getByRole("dialog", { name: /Kannada/ });
    await expect(kd).toBeVisible({ timeout: 15_000 });
    const nameBox = kd.getByText("Student name (Kannada)").locator("..").locator("input");
    await expect(nameBox).toHaveValue(/^[^A-Za-z]+$/, { timeout: 15_000 });        // the suggestion is already Kannada
    await nameBox.fill("ಸಿ ಇ ಒ ಟೆಸ್ಟ್");
    await kd.getByRole("button", { name: "Save" }).click();
    await expect(kd).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(() => one("SELECT name_kn FROM students WHERE id = ?", s.id)?.name_kn, { timeout: 15_000 }).toBe("ಸಿ ಇ ಒ ಟೆಸ್ಟ್");

    for (const [title, tables] of [["Rural Candidate Study Certificate", false], ["Article 371\\(J\\)", true]] as const) {
      const card = page.locator("main div").filter({ hasText: new RegExp(title) }).filter({ has: page.getByRole("button", { name: "Download" }) }).last();
      await card.getByRole("button", { name: "Download" }).click();
      const dlg = page.getByRole("dialog");
      await expect(dlg).toBeVisible({ timeout: 15_000 });
      await expect(dlg.getByText("The school (in Kannada)", { exact: true })).toBeVisible();
      if (tables) await expect(dlg.getByLabel("Class 1", { exact: true })).toBeVisible();
      else await dlg.getByText("Studied from class").locator("..").locator("input").fill("LKG");
      const [d] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), dlg.getByRole("button", { name: "Download" }).click()]);
      const bytes = fs.readFileSync((await d.path())!);
      expect(bytes.subarray(0, 4).toString(), title).toBe("%PDF");
      expect(pdfPages(bytes), `${title} pages`).toBe(1);
      await expect(dlg).toHaveCount(0, { timeout: 15_000 });
    }
    // Preview from the dialog shows the page
    const card = page.locator("main div").filter({ hasText: /Rural Candidate Study Certificate/ }).filter({ has: page.getByRole("button", { name: "Preview" }) }).last();
    await card.getByRole("button", { name: "Preview" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Preview" }).click();
    await expect(page.locator(".fixed.inset-0 img").first()).toBeVisible({ timeout: 40_000 });
  });
});

test.describe("E2E-LTR teacher service letter", () => {
  test("E2E-LTR-1 the super admin opens a teacher, fills the letter details and downloads a one-page PDF", async ({ page }) => {
    test.setTimeout(240_000);
    const t = await makeTeacher({ name: uiName("LtrTch"), subjects: ["Mathematics", "Science"], classes: ["1", "2"], joiningDate: "2021-06-03" });
    await openSuperAdmin(page);
    await nav(page, "Teachers");
    await page.getByPlaceholder(/Search name, ID, subject/).fill(t.name);
    await page.locator("main").getByTitle("View").first().click();
    await page.getByRole("button", { name: "Service Letter" }).click();
    const dlg = page.getByRole("dialog", { name: /Service/ });
    await expect(dlg).toBeVisible({ timeout: 15_000 });
    await expect(dlg).toContainText("Mathematics");                            // the subjects come from the record
    await expect(dlg.getByText("Employment start date").locator("..").locator("input")).toHaveValue("2021-06-03");
    await dlg.getByText("Refer to the teacher as").locator("..").locator("select").selectOption("she");
    await dlg.getByText("Signed by (name)").locator("..").locator("input").fill("Mrs ZZ Principal");
    await dlg.getByRole("button", { name: "Preview" }).click();
    await expect(page.getByAltText("Service letter preview")).toBeVisible({ timeout: 40_000 });
    await page.getByRole("button", { name: "Close preview" }).click();
    const [d] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), dlg.getByRole("button", { name: "Download", exact: true }).click()]);
    const bytes = fs.readFileSync((await d.path())!);
    expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
    expect(pdfPages(bytes)).toBe(1);
  });
});

test.describe("E2E-PEN student PEN number and Other details", () => {
  test("E2E-PEN-1 the profile shows them, editing saves them (digits only, at most 11) to the database", async ({ page }) => {
    test.setTimeout(240_000);
    const s = await makeStudent({ class: "1", section: "A", name: uiName("PenStu") });
    await openSuperAdmin(page);
    await nav(page, "Students");
    await page.getByPlaceholder(/Search by name/).fill(s.name);
    const row = page.locator("main").locator("tr, div").filter({ hasText: s.name }).filter({ has: page.getByRole("button", { name: "View" }) }).last();
    await row.getByRole("button", { name: "View" }).click();
    await page.locator("main").getByRole("button", { name: /^\s*Edit/i }).first().click();
    const pen = page.getByText("PEN Number", { exact: true }).locator("..").locator("input");
    await expect(pen).toBeVisible({ timeout: 15_000 });
    await pen.pressSequentially("12ab34-5678 90123456");                      // typed: letters and separators are dropped, 11 digits at most
    await expect(pen).toHaveValue("12345678901");
    await page.getByLabel("Other Details").fill("Needs front seat");
    await page.getByPlaceholder(/Name spelling correction/).fill("ZZ_TEST PEN number added");
    await page.getByRole("button", { name: "Save" }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT pen_number, other_details FROM students WHERE id = ?", s.id), { timeout: 20_000 }).toMatchObject({ pen_number: "12345678901", other_details: "Needs front seat" });
  });
});

test.describe("E2E-CMSM content manager", () => {
  test("E2E-CMSM-1 the content manager shows all its sections and an edit shows on the public website", async ({ page }) => {
    test.setTimeout(240_000);
    const issues = trackIssues(page);
    await signIn(page, contentSession);
    await page.addInitScript(() => localStorage.setItem("contentUser", JSON.stringify({ name: "Content", username: "content" })));
    await page.goto("/content");
    await page.waitForTimeout(2500);
    for (const label of ["Branding", "Home Page", "About", "Institutions", "Leadership", "Why Choose Us", "Contact Info"]) {
      await page.locator("aside button, nav button").filter({ hasText: label }).first().click();
      await page.waitForTimeout(700);
      await expect(page.locator("main").first(), label).not.toBeEmpty();
    }
    await page.locator("aside button, nav button").filter({ hasText: "About" }).first().click();
    const editBtn = page.locator("main").getByRole("button", { name: /^Edit/ }).first();
    if (await editBtn.count()) await editBtn.click();
    const inputs = page.locator("main input[type=text], main textarea");
    await expect(inputs.first()).toBeVisible();
    const title = `ZZTEST About ${letters()}`;
    const original = await inputs.first().inputValue();
    await inputs.first().fill(title);
    await page.getByRole("button", { name: /Save|Update|Apply/ }).first().click();
    await confirmIfAsked(page);
    await expect.poll(async () => JSON.stringify(one("SELECT value FROM system_settings WHERE key = 'website_content'") ?? ""), { timeout: 20_000 }).toContain(title);
    await page.goto("/");
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 20_000 });
    // put the original text back
    await page.goto("/content");
    await page.locator("aside button, nav button").filter({ hasText: "About" }).first().click();
    if (await page.locator("main").getByRole("button", { name: /^Edit/ }).count()) await page.locator("main").getByRole("button", { name: /^Edit/ }).first().click();
    await page.locator("main input[type=text], main textarea").first().fill(original);
    await page.getByRole("button", { name: /Save|Update|Apply/ }).first().click();
    await confirmIfAsked(page);
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
  });
});

test.describe("E2E-TCHP teacher portal data entry", () => {
  test("E2E-TCHP-1 a teacher marks attendance for their class and it is saved under their name", async ({ page }) => {
    test.setTimeout(240_000);
    const t = await makeTeacher({ classes: ["3"], classTeacherFor: [{ classId: "3", section: "A" }] });
    const s = await makeStudent({ class: "3", section: "A", name: uiName("TAtt") });
    const { db } = await import("../helpers/db");
    db().exec("DELETE FROM attendance_entries WHERE attendance_record_id IN (SELECT id FROM attendance_records WHERE date = '2033-04-11' AND class_id = '3'); DELETE FROM attendance_records WHERE date = '2033-04-11' AND class_id = '3';");
    await signIn(page, teacherSession({ id: t.id, name: t.name, teacherId: t.teacherId }));
    await page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t);
    await page.goto("/teacher");
    await page.locator("aside button, nav button").filter({ hasText: "Attendance" }).first().click();
    await page.locator('main input[type="date"]').first().fill("2033-04-11");
    const sel = page.locator("main select");
    await sel.nth(0).selectOption({ label: "Class 3" });
    await page.waitForTimeout(500);
    await sel.nth(1).selectOption({ label: /Section A|^A$/.test("A") ? "A" : "A" }).catch(async () => { await sel.nth(1).selectOption({ index: 2 }); });
    const row = page.locator("main").locator("tr, div").filter({ hasText: s.name }).filter({ has: page.getByRole("button", { name: "A", exact: true }) }).last();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.getByRole("button", { name: "A", exact: true }).click();
    await page.getByRole("button", { name: "Save Attendance" }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT ar.marked_by m FROM attendance_records ar JOIN attendance_entries ae ON ae.attendance_record_id = ar.id WHERE ae.student_id = ? AND ar.date = '2033-04-11'", s.id)?.m, { timeout: 25_000 }).toBe(t.name);
  });

  test("E2E-TCHP-2 a teacher enters oral + written marks for their class through the Exams screen", async ({ page }) => {
    test.setTimeout(300_000);
    const t = await makeTeacher({ classes: ["4"], subjects: ["English"] });
    const s = await makeStudent({ class: "4", section: "A", name: uiName("TMark") });
    const ttId = await makeTimetable({ examName: "SA-2", classNum: "4", startDate: "2035-03-01", endDate: "2035-03-05", examMode: "oral_written",
      entries: [{ subject: "English", date: "2035-03-01", startTime: "10:00", endTime: "12:00", maxOral: 10, maxWritten: 30, maxMarks: 40 }] });
    await patch(`/api/super-admin/exam-timetables/${ttId}`, { isCompleted: true });
    await signIn(page, teacherSession({ id: t.id, name: t.name, teacherId: t.teacherId }));
    await page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t);
    await page.goto("/teacher");
    await page.locator("aside button, nav button").filter({ hasText: /^\s*Exams\s*$/ }).first().click();   // not "Upcoming Exams"
    await page.getByRole("button", { name: "Marks Entry" }).first().click();
    const sel = page.locator("main select");
    await sel.nth(0).selectOption({ label: "Class 4" });
    await page.waitForTimeout(500);
    await sel.nth(1).selectOption({ label: "Section A" });
    const opt = await sel.nth(2).evaluate(el => { const o = [...(el as HTMLSelectElement).options].find(x => /SA-2.*2035/.test(x.text)); return o ? o.value : null; });
    expect(opt, "the oral + written exam is offered to the teacher").not.toBeNull();
    await sel.nth(2).selectOption(opt!);
    const row = page.locator("tr").filter({ hasText: s.name });
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.locator('input[placeholder="Oral"]').first().fill("8");
    await row.locator('input[placeholder="Writ."]').first().fill("27");
    await page.getByRole("button", { name: /Save All Marks/ }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT sm.obtained_marks o FROM subject_marks sm JOIN student_exam_marks sem ON sem.id = sm.exam_mark_id WHERE sem.student_id = ?", s.id)?.o, { timeout: 25_000 }).toBe(35);
    expect(one("SELECT created_by FROM student_exam_marks WHERE student_id = ?", s.id)?.created_by).toBe(t.name);
  });

  test("E2E-TCHP-3 a teacher can assign homework and a parent can read it", async ({ page }) => {
    test.setTimeout(240_000);
    const t = await makeTeacher({ classes: ["2"], classTeacherFor: [{ classId: "2", section: "A" }] });
    await signIn(page, teacherSession({ id: t.id, name: t.name, teacherId: t.teacherId }));
    await page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t);
    await page.goto("/teacher");
    await page.locator("aside button, nav button").filter({ hasText: "Home Work" }).first().click();
    const sel = page.locator("main select");
    await sel.nth(0).selectOption({ label: "Class 2" });
    await page.waitForTimeout(400);
    await sel.nth(1).selectOption({ index: 1 });
    await page.locator('main input[type="date"]').first().fill("2033-09-19");
    await page.waitForTimeout(1500);
    await page.locator("main").getByText("English", { exact: true }).first().click();      // the editor opens for the chosen subject
    const box = page.locator("main textarea").first();
    await expect(box).toBeVisible({ timeout: 20_000 });
    await box.fill("ZZTEST read chapter 3");
    await page.getByRole("button", { name: /Save/ }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT content FROM homework WHERE date = '2033-09-19' AND class_id = '2' AND content LIKE 'ZZTEST%'")?.content, { timeout: 20_000 }).toBe("ZZTEST read chapter 3");
  });
});

test.describe("E2E-A11Y accessibility scans (axe)", () => {
  const pages: [string, string][] = [["/", "home page"], ["/super-admin-login", "super admin login"], ["/parent-login", "parent login"], ["/teacher-login", "teacher login"], ["/admin-login", "accountant login"], ["/content-login", "content login"]];
  for (const [path, label] of pages) {
    test(`E2E-A11Y ${label}: no serious or critical accessibility violations @finding @sev:minor`, async ({ page }) => {
      await page.goto(path);
      await page.waitForTimeout(1500);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const bad = r.violations.filter(v => v.impact === "serious" || v.impact === "critical").map(v => `${v.id} (${v.impact}, ${v.nodes.length} elements): ${v.help} :: ${v.nodes.slice(0, 12).map(n => n.target.join(" ") + " [" + (n.any[0]?.message ?? "").replace(/Element has insufficient color contrast of /, "") + "]").join(" | ")}`);
      expect(bad).toEqual([]);
    });
  }
  test("E2E-A11Y super admin dashboard: no serious or critical accessibility violations @finding @sev:minor", async ({ page }) => {
    await openSuperAdmin(page);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const bad = r.violations.filter(v => v.impact === "serious" || v.impact === "critical").map(v => `${v.id} (${v.impact}, ${v.nodes.length} elements): ${v.help} :: ${v.nodes.slice(0, 12).map(n => n.target.join(" ") + " [" + (n.any[0]?.message ?? "").replace(/Element has insufficient color contrast of /, "") + "]").join(" | ")}`);
    expect(bad).toEqual([]);
  });
  test("E2E-A11Y a form dialog (Add Student) can be reached with the keyboard and closed with Escape @finding @sev:minor", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Students");
    await page.getByRole("button", { name: "Add Student" }).first().click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".fixed.inset-0")).toHaveCount(0);
  });
  void post;
});
