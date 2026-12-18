// E2E-TCH (teacher portal) and E2E-PAR (parent portal): navigation, data scoping, and the values parents/teachers see
// compared with the database. Sessions are set the same way the login pages set them (the portals only keep a
// localStorage flag); the real login pages are tested in login-and-guards.spec.ts.
import { test, expect, type Page } from "@playwright/test";
import { post, put } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, phone, cleanupTestData } from "../helpers/fixtures";
import { one, count, all } from "../helpers/db";
import { trackIssues, confirmIfAsked, signIn } from "./helpers";
import { teacherSession, parentSession } from "../helpers/session";

test.afterAll(() => cleanupTestData());

const asTeacher = async (page: Page, t: { id: number; teacherId: string; name: string }) => { await signIn(page, teacherSession(t)); await
  page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t); };
const asParent = async (page: Page, s: { id: number; name: string; fatherPhone: string }) => { await signIn(page, parentSession(s.fatherPhone)); await
  page.addInitScript(u => localStorage.setItem("parentUser", JSON.stringify({ name: "ZZ_TEST Father", phone: u.fatherPhone, childId: u.id, childName: u.name, class: "1", section: "A", siblingCount: 1 })), s); };
const side = (page: Page, label: string | RegExp) => page.locator("aside button, nav button").filter({ hasText: label }).first();

let teacher: Awaited<ReturnType<typeof makeTeacher>>;
let child: Awaited<ReturnType<typeof makeStudent>>;

// Shared people for every test in this file (created once; each test is otherwise independent)
test.beforeAll(async () => {
  teacher = await makeTeacher({ classes: ["2"], subjects: ["English"], classTeacherFor: [{ classId: "2", section: "A" }] });
  child = await makeStudent({ class: "2", section: "A", tuitionFee: 10000, booksFee: 500, customFees: [{ name: "Trip", amount: 300, discount: 0 }] });
});

test.describe("E2E-TCH teacher portal", () => {
  test("E2E-TCH-1 every teacher menu item opens without JavaScript or server errors", async ({ page }) => {
    const issues = trackIssues(page);
    await asTeacher(page, teacher);
    await page.goto("/teacher");
    await expect(page.getByText(`Welcome, ${teacher.name}`)).toBeVisible({ timeout: 30_000 });
    for (const label of ["Students", "Academics", "Attendance", "Home Work", "Exams", "Leaves", "Events & Calendar", "Messages", "Dashboard"]) {
      await side(page, label).click();
      await page.waitForTimeout(900);
      await expect(page.locator("main").first(), label).not.toBeEmpty();
    }
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
    expect(issues.badApi, issues.badApi.join(" | ")).toEqual([]);
  });

  test("E2E-TCH-2 the Students list shows only the students of the teacher's own classes", async ({ page }) => {
    const mine = await makeStudent({ class: "2", section: "A" });
    const other = await makeStudent({ class: "4", section: "A" });
    await asTeacher(page, teacher);
    await page.goto("/teacher");
    await side(page, "Students").click();
    await page.getByPlaceholder(/Search by name/).fill("ZZ_TEST");
    await expect(page.getByText(mine.name).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(other.name)).toHaveCount(0);
    const options = await page.locator("main select").first().locator("option").allInnerTexts();
    expect(options.join("|"), "class filter lists only assigned classes").not.toMatch(/Class 4/);
  });

  test("E2E-TCH-3 the Academics screen only offers the teacher's own classes @finding @sev:minor", async ({ page }) => {
    await asTeacher(page, teacher);
    await page.goto("/teacher");
    await side(page, "Academics").click();
    const select = page.locator("main select").first();
    await expect.poll(async () => await select.locator("option").count(), { timeout: 15_000, message: "class list loads" }).toBeGreaterThan(1);
    const options = await select.locator("option").allInnerTexts();
    expect(options.join("|")).not.toMatch(/Class 4|Class 5|Navodaya/);
  });

  test("E2E-TCH-4 the Exams area is read-only for teachers: no Manage Exams tab and no Add Timetable button", async ({ page }) => {
    await asTeacher(page, teacher);
    await page.goto("/teacher");
    await side(page, /^\s*Exams\s*$/).click();   // not "Upcoming Exams"
    await expect(page.getByRole("button", { name: "Marks Entry" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Manage Exams" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add Timetable" })).toHaveCount(0);
  });

  test("E2E-TCH-5 a teacher sees only the timetables of their own classes", async ({ page }) => {
    await asTeacher(page, teacher);
    await page.goto("/teacher");
    await side(page, /^\s*Exams\s*$/).click();   // not "Upcoming Exams"
    await page.getByRole("button", { name: "Timetables" }).first().click();
    const total = (await page.getByText(/\d+ timetable\(s\)/).first().innerText());
    const shown = Number(/(\d+)/.exec(total)?.[1]);
    const mineInDb = count("exam_timetables", "class_num = '2' OR class_num LIKE '2-%'");
    expect(shown, "timetables of other classes are listed too").toBeLessThanOrEqual(mineInDb);
  });

  test("E2E-TCH-6 applying for leave stores a Pending application for the teacher", async ({ page }) => {
    await asTeacher(page, teacher);
    await page.goto("/teacher");
    await side(page, "Leaves").click();
    await page.locator('main input[type="date"]').first().fill("2033-10-10");
    await page.getByPlaceholder("Reason for leave…").fill("ZZ_TEST family function");
    await page.getByRole("button", { name: "Submit" }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT status FROM leave_applications WHERE reason = 'ZZ_TEST family function'")?.status, { timeout: 15_000 }).toBe("Pending");
    await page.reload();                                   // the application must also be listed after a reload
    await side(page, "Leaves").click();
    await expect(page.getByText("ZZ_TEST family function").first()).toBeVisible({ timeout: 25_000 });
  });

  test("E2E-TCH-8 Leaves: a teacher can ask for a half day leave (Session 1)", async ({ page }) => {
    await asTeacher(page, teacher);
    await page.goto("/teacher");
    await side(page, "Leaves").click();
    await page.locator('main input[type="date"]').first().fill("2033-10-12");
    await page.getByRole("radio", { name: "Half day leave (Session 1)" }).check();
    await page.getByPlaceholder("Reason for leave…").fill("ZZ_TEST half day");
    await page.getByRole("button", { name: "Submit" }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT leave_session, total_days FROM leave_applications WHERE reason = 'ZZ_TEST half day'"), { timeout: 15_000 })
      .toEqual({ leave_session: "Session 1", total_days: 0.5 });
    await expect(page.getByText("Half day (Session 1)").first()).toBeVisible({ timeout: 15_000 });
  });

  test("E2E-TCH-7 the change-password window opens and refuses a wrong current password", async ({ page }) => {
    await post(`/api/super-admin/teachers/${teacher.id}/password`);
    await asTeacher(page, teacher);
    await page.goto("/teacher");
    await side(page, "Change Password").click();
    const m = page.locator(".fixed.inset-0").last();
    const boxes = m.locator('input[type="password"], input[type="text"]');
    await expect(boxes.first()).toBeVisible();
    await boxes.nth(0).fill("definitely-wrong");
    await boxes.nth(1).fill("newpass1");
    if (await boxes.count() > 2) await boxes.nth(2).fill("newpass1");
    await m.getByRole("button", { name: /save|change|update|submit/i }).first().click();
    await expect(page.getByText(/incorrect|wrong|invalid/i).first()).toBeVisible({ timeout: 10_000 });
  });
});

test.describe("E2E-PAR parent portal", () => {
  test("E2E-PAR-1 every parent menu item opens without errors", async ({ page }) => {
    const issues = trackIssues(page);
    await asParent(page, child);
    await page.goto("/parent");
    await expect(page.getByText(child.name).first()).toBeVisible({ timeout: 30_000 });
    for (const label of ["Fee Details", "Academics", "Home Work", "Transport", "Events & Photos", "Remarks & Complaints", "Leaves", "Dashboard"]) {
      await side(page, label).click();
      await page.waitForTimeout(800);
      await expect(page.locator("main").first(), label).not.toBeEmpty();
    }
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
    expect(issues.badApi, issues.badApi.join(" | ")).toEqual([]);
  });

  test("E2E-PAR-2 Fee Details shows the total, paid and due that match the database and the shared fee maths", async ({ page }) => {
    await post("/api/super-admin/fee-collections", { studentId: child.id, amount: 4000, receiptNo: uniq("RCPP"), school: "CUITA School" });
    await asParent(page, child);
    await page.goto("/parent");
    await side(page, "Fee Details").click();
    await expect(page.getByText("₹10,800").first()).toBeVisible({ timeout: 15_000 });     // 10000 + 500 + 300
    await expect(page.getByText("₹4,000").first()).toBeVisible();
    await expect(page.getByText("₹6,800").first()).toBeVisible();
  });

  test("E2E-PAR-3 Academics shows the combined total of an oral + written subject and no one else's marks", async ({ page }) => {
    await post("/api/super-admin/exam-marks", { studentId: child.id, examType: "SA-1", classId: "2", section: "A", academicYear: "2025-26",
      subjectMarks: [{ subject: "English", maxOral: 10, maxWritten: 30, obtainedOral: 9, obtainedWritten: 25 }] });
    await post("/api/super-admin/exam-marks/send", { classId: "2", section: "A", examType: "SA-1", academicYear: "2025-26" });   // parents see marks only once sent
    await asParent(page, child);
    await page.goto("/parent");
    await side(page, "Academics").click();
    await expect(page.getByText("English").first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("34", { exact: true }).first()).toBeVisible();     // 9 + 25
    await expect(page.getByText("40", { exact: true }).first()).toBeVisible();
  });

  test("E2E-PAR-4 Attendance tab shows the percentage for the marked days", async ({ page }) => {
    for (const [d, st] of [["2033-01-03", "Present"], ["2033-01-04", "Present"], ["2033-01-05", "Absent"], ["2033-01-06", "Present"]] as const)
      await post("/api/super-admin/attendance", { classId: "2", section: "A", date: d, entries: [{ studentId: child.id, status: st }] });
    await asParent(page, child);
    await page.goto("/parent");
    await side(page, "Academics").click();
    await page.getByRole("button", { name: "Attendance" }).first().click();
    await expect(page.getByText(/75(\.0)?\s*%/).first()).toBeVisible({ timeout: 15_000 });   // shown as "75.0%"
  });

  test("E2E-PAR-5 a parent can apply for leave; the teacher approves it and the parent sees the new status", async ({ page }) => {
    await asParent(page, child);
    await page.goto("/parent");
    await side(page, "Leaves").click();
    await page.locator('main input[type="date"]').first().fill("2033-11-10");
    await page.getByPlaceholder(/Reason/i).first().fill("ZZ_TEST fever");
    await page.getByRole("button", { name: /submit|apply/i }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT id FROM leave_applications WHERE reason = 'ZZ_TEST fever'")?.id, { timeout: 15_000 }).toBeTruthy();
    const id = one("SELECT id FROM leave_applications WHERE reason = 'ZZ_TEST fever'")!.id;
    await put(`/api/super-admin/leaves/${id}`, { status: "Approved", reviewedBy: teacher.name, remarks: "Get well soon" });
    await page.reload();
    await side(page, "Leaves").click();
    await expect(page.getByText(/Approved/).first()).toBeVisible({ timeout: 15_000 });
  });

  test("E2E-PAR-6 a message to the class teacher reaches the teacher's Messages screen", async ({ page }) => {
    await asParent(page, child);
    await page.goto("/parent");
    await side(page, "Remarks & Complaints").click();
    await page.getByRole("button", { name: "My Messages" }).first().click();
    await page.getByPlaceholder("Enter subject").fill("ZZ_TEST Homework doubt");
    await page.locator("main textarea").first().fill("ZZ_TEST please explain page 5");
    await page.getByRole("button", { name: /send|submit/i }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => count("parent_messages", "student_id = ?", child.id), { timeout: 15_000 }).toBeGreaterThan(0);
    const tPage = await page.context().newPage();
    await asTeacher(tPage, teacher);
    await tPage.goto("/teacher");
    await side(tPage, "Messages").click({ timeout: 45_000 });
    await expect(tPage.getByText(/ZZ_TEST please explain page 5/).first()).toBeVisible({ timeout: 15_000 });
  });


  test("E2E-PAR-6b the class teacher adds a complaint about a student; the parent sees it under Remarks & Complaints and responds; the teacher sees the response", async ({ page }) => {
    const subject = "ZZ_TEST Late to class";
    const tPage = await page.context().newPage();
    await asTeacher(tPage, teacher);
    await tPage.goto("/teacher");
    await side(tPage, "Messages").click({ timeout: 45_000 });
    await tPage.getByRole("button", { name: /New Remark \/ Complaint/ }).click();
    await tPage.getByLabel("Student", { exact: true }).selectOption(String(child.id));
    await tPage.getByPlaceholder("Subject").fill(subject);
    await tPage.getByPlaceholder(/Write the remark or complaint/).fill("ZZ_TEST he was late three times");
    await tPage.getByRole("button", { name: "Send to Parent" }).click();
    await expect.poll(() => count("parent_messages", "student_id = ? AND sender = 'teacher'", child.id), { timeout: 15_000 }).toBe(1);
    await expect(tPage.getByText("Awaiting parent").first()).toBeVisible({ timeout: 15_000 });
    await asParent(page, child);
    await page.goto("/parent");
    await side(page, "Remarks & Complaints").click();
    await expect(page.getByText(subject).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/ZZ_TEST he was late three times/).first()).toBeVisible();
    await page.getByLabel("Your response").first().fill("ZZ_TEST I will speak to him");
    await page.getByRole("button", { name: "Respond" }).first().click();
    await expect.poll(() => count("parent_messages", "student_id = ? AND parent_response = ?", child.id, "ZZ_TEST I will speak to him"), { timeout: 15_000 }).toBe(1);
    await expect(page.getByText("Your response:").first()).toBeVisible({ timeout: 15_000 });
    // the parent login replaced the shared session cookie, so the teacher looks again in a browser of their own
    const ctx = await page.context().browser()!.newContext();
    const t2 = await ctx.newPage();
    await asTeacher(t2, teacher);
    await t2.goto("/teacher");
    await side(t2, "Messages").click({ timeout: 45_000 });
    await expect(t2.getByText(/ZZ_TEST I will speak to him/).first()).toBeVisible({ timeout: 15_000 });
    await ctx.close();
  });

  test("E2E-PAR-7 a parent only sees their own child: other students' names never appear", async ({ page }) => {
    const other = await makeStudent({ class: "2", section: "A" });
    await asParent(page, child);
    await page.goto("/parent");
    for (const label of ["Dashboard", "Academics", "Fee Details", "Home Work"]) { await side(page, label).click(); await page.waitForTimeout(600); }
    await expect(page.getByText(other.name)).toHaveCount(0);
  });

  test("E2E-PAR-8 the dashboard fits a phone screen without sideways scrolling @mobile", async ({ page }) => {
    await asParent(page, child);
    await page.goto("/parent");
    await page.waitForTimeout(1500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);
    void all; void phone;
  });
});
