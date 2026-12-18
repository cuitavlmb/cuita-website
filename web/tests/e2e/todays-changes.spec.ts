// E2E-TDY: the changes of 14 Dec 2026 through the real screens, each value checked in the database.
//   1 AM/PM in Add Exam Timetable   2 half day absence (FA / HA), salary and half day leave   3 Teachers/Staff only events
//   4 Pending fee reminder + the parent website bell   5 Upcoming Exams (parent and teacher)   6 menu order (Events last but one)
import { test, expect, type Page } from "@playwright/test";
import { post, del } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";
import { trackIssues, openSuperAdmin, confirmIfAsked, signIn } from "./helpers";
import { teacherSession, parentSession } from "../helpers/session";
import { nav, modal } from "../fields/forms";
import { payMonth, schoolDate } from "../../src/lib/salary";

test.describe.configure({ mode: "serial" });

const asTeacher = async (page: Page, t: { id: number; teacherId: string; name: string }) => {
  await signIn(page, teacherSession(t));
  await page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t);
  await page.goto("/teacher");
  await expect(page.getByText(`Welcome, ${t.name}`)).toBeVisible({ timeout: 30_000 });
};
const asParent = async (page: Page, s: { id: number; name: string; fatherPhone: string }, cls: string, section: string) => {
  await signIn(page, parentSession(s.fatherPhone));
  await page.addInitScript(([u, c, sec]) => localStorage.setItem("parentUser", JSON.stringify({ name: "ZZ_TEST Father", phone: u.fatherPhone, childId: u.id, childName: u.name, class: c, section: sec, siblingCount: 1 })), [s, cls, section] as const);
  await page.goto("/parent");
  await expect(page.locator("aside").getByText(s.name).first()).toBeVisible({ timeout: 30_000 });
};
const side = (page: Page, label: string | RegExp) => page.locator("aside button, nav button").filter({ hasText: label }).first();
const menu = async (page: Page) => (await page.locator("aside nav button").allInnerTexts()).map(t => t.replace(/\s+/g, " ").trim()).filter(Boolean);
const timetables: number[] = [];
const events: number[] = [];

test.afterAll(async () => {
  for (const id of timetables) await del(`/api/super-admin/exam-timetables/${id}`);
  for (const id of events) await del(`/api/super-admin/events/${id}`);
  cleanupTestData();
});

// ── 1. AM / PM ────────────────────────────────────────────────────────────────────────────────────────────────────
test("E2E-TDY-1 Add Exam Timetable: every AM/PM box is fully visible (not covered by the next column) and PM is saved", async ({ page }) => {
  test.setTimeout(240_000);
  const issues = trackIssues(page);
  await openSuperAdmin(page);
  await nav(page, "Exams");
  await page.getByRole("button", { name: "Timetables" }).first().click();
  await page.getByRole("button", { name: "Add Timetable" }).first().click();
  const m = modal(page);
  const sel = m.locator("select");
  // waits until the option has loaded (the lists come from the server), then picks it
  const pick = async (i: number, re: RegExp) => {
    const find = () => sel.nth(i).evaluate((el, s) => [...(el as HTMLSelectElement).options].find(o => new RegExp(s).test(o.text))?.value ?? null, re.source);
    await expect.poll(find, { timeout: 30_000 }).not.toBeNull();
    await sel.nth(i).selectOption((await find())!);
  };
  await pick(0, /^FA-1$/);
  await pick(1, /^Class 2$/);
  await pick(2, /All Sections/);
  const START = "2034-02-01";
  await m.locator('input[type="date"]').nth(0).fill(START);
  await m.locator('input[type="date"]').nth(1).fill("2034-02-20");
  const rows = m.locator("div.grid.items-center");
  await expect(rows.first()).toBeVisible();
  const n = await rows.count();
  expect(n).toBeGreaterThan(3);

  // the AM/PM box of every time group is inside its own column: the point at its middle is the box itself
  const ampm = m.locator('select[aria-label$=" AM or PM"]:not([disabled])');
  const boxes = await ampm.count();
  expect(boxes).toBeGreaterThanOrEqual(n * 2);
  for (let i = 0; i < boxes; i++) {
    const box = ampm.nth(i);
    await box.scrollIntoViewIfNeeded();
    const hit = await box.evaluate(el => { const r = el.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return at === el || el.contains(at); });
    expect(hit, `AM/PM box ${i + 1} is covered`).toBe(true);
    expect((await box.boundingBox())!.width, "AM/PM box wide enough for its text").toBeGreaterThanOrEqual(48);
  }

  // row 1: 2:00 PM – 4:30 PM; the rest get a date
  for (let i = 0; i < n; i++) await rows.nth(i).locator('input[type="date"]').fill(`2034-02-${String(i + 1).padStart(2, "0")}`);
  const r0 = rows.first();
  await r0.locator('select[aria-label="Start time 1 hour"]').selectOption("2");
  await r0.locator('select[aria-label="Start time 1 AM or PM"]').selectOption("PM");
  await r0.locator('select[aria-label="End time 1 hour"]').selectOption("4");
  await r0.locator('select[aria-label="End time 1 minute"]').selectOption("30");
  await r0.locator('select[aria-label="End time 1 AM or PM"]').selectOption("PM");
  await expect(r0.locator('select[aria-label="Start time 1 AM or PM"]')).toHaveValue("PM");
  await m.getByRole("button", { name: /Save Timetable/ }).click();
  // the "Save this timetable?" box (same click as the existing E2E-EXAM-3 test)
  await page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(confirm|ok|yes|save|create)/i }).first().click();
  await expect.poll(() => one("SELECT id FROM exam_timetables WHERE start_date = ? AND exam_name = 'FA-1' AND class_num = '2'", START)?.id, { timeout: 20_000 }).toBeTruthy();
  const id = one("SELECT id FROM exam_timetables WHERE start_date = ? AND exam_name = 'FA-1' AND class_num = '2'", START)!.id;
  timetables.push(id);
  expect(one("SELECT start_time, end_time FROM exam_timetable_entries WHERE exam_timetable_id = ? ORDER BY date LIMIT 1", id)).toEqual({ start_time: "14:00", end_time: "16:30" });
  expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
});

// ── 2. Half day: teacher's My Attendance, salary, parent half day leave ──────────────────────────────────────────────
test("E2E-TDY-2 a half day absence (HA) shows on the teacher's My Attendance and as half a day on the Salary screen", async ({ page }) => {
  const t = await makeTeacher({ salary: 31000, classes: ["2"] });
  const M = payMonth();
  for (const [d, status] of [[2, "Absent"], [3, "Half Day Absent"]] as const)
    expect((await post("/api/super-admin/teacher-attendance", { date: `${M.key}-0${d}`, markedBy: "t", entries: [{ teacherId: t.id, status }] })).status).toBe(200);
  expect((await post("/api/super-admin/teacher-attendance", { date: schoolDate(), markedBy: "t", entries: [{ teacherId: t.id, status: "Half Day Absent" }] })).status).toBe(200);

  await openSuperAdmin(page);
  await side(page, /^Salary$/).click();
  await page.getByPlaceholder("Name or role…").fill(t.name);
  const row = page.locator("tbody tr").filter({ hasText: t.name });
  await expect(row).toHaveCount(1, { timeout: 15_000 });
  await expect(row).toContainText("1.5");
  await expect(row).toContainText("1 FA + 1 HA");
  await expect(row).toContainText(new Intl.NumberFormat("en-IN").format(Math.round(31000 - (31000 / M.days) * 0.5)));

  const tp = await page.context().newPage();
  await asTeacher(tp, t);
  await side(tp, "My Attendance").click();
  await expect(tp.getByTestId("my-attendance-today")).toContainText("HA", { timeout: 15_000 });
  await expect(tp.getByTestId("my-attendance-today")).toContainText("Half day absent (HA)");
});

test("E2E-TDY-3 a parent asks for a half day leave (Session 2); the class teacher sees it with the session", async ({ page }) => {
  const teacher = await makeTeacher({ classes: ["2"], classTeacherFor: [{ classId: "2", section: "B" }] });
  const kid = await makeStudent({ class: "2", section: "B" });
  await asParent(page, kid, "2", "B");
  await side(page, "Leaves").click();
  await page.locator('main input[type="date"]').first().fill("2033-11-15");
  await page.getByRole("radio", { name: "Half day leave (Session 2)" }).check();
  await page.getByPlaceholder(/Reason/i).first().fill("ZZ_TEST doctor visit");
  await page.getByRole("button", { name: /submit/i }).first().click();
  await confirmIfAsked(page);
  await expect.poll(() => one("SELECT leave_session, total_days FROM leave_applications WHERE reason = 'ZZ_TEST doctor visit'"), { timeout: 15_000 })
    .toEqual({ leave_session: "Session 2", total_days: 0.5 });
  expect(count("staff_notifications", "audience = ? AND type = 'leave' AND body LIKE ?", `teacher:${teacher.id}`, "%Session 2%")).toBe(1);
  const tp = await page.context().newPage();
  await asTeacher(tp, teacher);
  await side(tp, "Leaves").click();
  await tp.locator("main").getByRole("button", { name: "Leave Requests from Students" }).click();
  await expect(tp.getByText("Half day (Session 2)").first()).toBeVisible({ timeout: 15_000 });
});

// ── 3. Teachers/Staff only events ───────────────────────────────────────────────────────────────────────────────────
test("E2E-TDY-4 an event for Teachers/Staff only: added from the form, shown to a teacher, never to a parent", async ({ page }) => {
  const title = uniq("StaffOnly");
  await openSuperAdmin(page);
  await side(page, "Events & Academic Calendar").click();
  await page.getByRole("button", { name: "Add Event" }).first().click();
  const m = modal(page);
  await m.getByPlaceholder(/Annual Day/).fill(title);
  await m.locator('input[type="date"]').first().fill("2033-12-20");
  await m.getByRole("button", { name: /^All$/ }).click();                  // the Visible to picker
  await m.getByLabel("Teachers/Staff only").check();
  await m.getByText("Visible to", { exact: true }).click();                // close the picker
  await expect(m.getByText(/parents do not/)).toBeVisible();
  await m.getByRole("button", { name: "Add Event", exact: true }).click();
  await confirmIfAsked(page);
  await expect.poll(() => one("SELECT id, audience_type FROM school_events WHERE title = ?", title)?.audience_type, { timeout: 15_000 }).toBe("staff");
  const id = one("SELECT id FROM school_events WHERE title = ?", title)!.id;
  events.push(id);
  expect(count("notifications", "dedupe_key = ?", `event-${id}`)).toBe(0);   // no parent was told

  const t = await makeTeacher({ classes: ["1"] });
  const tp = await page.context().newPage();
  await asTeacher(tp, t);
  await side(tp, "Events & Calendar").click();
  await tp.getByRole("button", { name: /All Events/ }).first().click().catch(() => {});
  await expect(tp.getByText(title).first()).toBeVisible({ timeout: 15_000 });
  await expect(tp.getByText("For: Teachers/Staff only").first()).toBeVisible();

  const kid = await makeStudent({ class: "1", section: "A" });
  const pp = await page.context().newPage();
  await asParent(pp, kid, "1", "A");
  await side(pp, "Events & Photos").click();
  await pp.waitForTimeout(2500);
  await expect(pp.getByText(title)).toHaveCount(0);
});

// ── 4. Pending fee reminder and the parent website bell ─────────────────────────────────────────────────────────────
test("E2E-TDY-5 Trigger Notification > Pending Fee Reminder for Class 3 B: only parents with dues are told; the parent's bell shows it", async ({ page }) => {
  const owes = await makeStudent({ class: "3", section: "B", tuitionFee: 4500 });
  const issues = trackIssues(page);
  await openSuperAdmin(page);
  await side(page, "Trigger Notification").click();
  await page.getByRole("button", { name: /Pending Fee Reminder/ }).click();
  await page.locator("#trg-class").selectOption({ label: "Class 3" });
  await page.locator("#trg-section").selectOption("B");
  const row = page.locator("tbody tr").filter({ hasText: owes.name });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row).toContainText("₹");
  const btn = page.getByRole("button", { name: /Trigger Reminder \(\d+ parents?\)/ });
  await expect(btn).toBeEnabled();
  await btn.click();
  await confirmIfAsked(page);
  await expect(page.getByText(/Reminder sent to the parents of \d+ student/)).toBeVisible({ timeout: 20_000 });
  const key = `fee-reminder-${owes.id}-${schoolDate()}`;
  expect(count("notifications", "phone = ? AND dedupe_key = ?", owes.fatherPhone, key)).toBe(1);
  expect(one("SELECT class_id, section FROM notification_trigger_log ORDER BY id DESC LIMIT 1")).toEqual({ class_id: "3", section: "B" });
  expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);

  const pp = await page.context().newPage();
  await asParent(pp, owes, "3", "B");
  await expect(pp.getByTestId("parent-unread")).toBeVisible({ timeout: 15_000 });
  await pp.getByRole("button", { name: "Notifications" }).click();
  await expect(pp.getByText("Fee reminder").first()).toBeVisible();
  await expect(pp.getByText(new RegExp(`school fee is pending for ${owes.name}`)).first()).toBeVisible();
  await expect(pp.getByTestId("parent-unread")).toHaveCount(0);                 // opening the bell marks them read
});

// ── 5. Upcoming Exams ──────────────────────────────────────────────────────────────────────────────────────────────
test("E2E-TDY-6 Upcoming Exams: the parent sees the child's class exams (no completed ones); the teacher filters by class", async ({ page }) => {
  const name = uniq("UEX");
  const add = async (classNum: string, start: string, end: string) => {
    const r = await post("/api/super-admin/exam-timetables", { examName: name, examMode: "written", scope: "class", classNum, startDate: start, endDate: end,
      entries: [{ subject: "English", date: start, startTime: "14:00", endTime: "16:30", maxMarks: 40 }] });
    expect(r.status).toBe(200); timetables.push(r.json.id); return r.json.id as number;
  };
  await add("2", "2097-05-04", "2097-05-06");
  const done = await add("2", "2097-04-01", "2097-04-02");
  await (await import("../helpers/api")).patch(`/api/super-admin/exam-timetables/${done}`, { isCompleted: true });
  await add("1", "2097-06-01", "2097-06-02");

  const kid = await makeStudent({ class: "2", section: "A" });
  await asParent(page, kid, "2", "A");
  await side(page, "Upcoming Exams").click();
  const cards = page.getByTestId("upcoming-exam").filter({ hasText: name });
  await expect(cards).toHaveCount(1, { timeout: 15_000 });                     // Class 2, not completed; not the Class 1 one
  await expect(cards.first()).toContainText("04 May 2097");
  await expect(cards.first()).toContainText("2:00 PM – 4:30 PM");
  await expect(page.getByText(/the soonest first/)).toHaveCount(0);            // the subtitle line was removed

  const t = await makeTeacher({ classes: ["1", "2"] });
  const tp = await page.context().newPage();
  await asTeacher(tp, t);
  await side(tp, "Upcoming Exams").click();
  await expect(tp.getByTestId("upcoming-exam").filter({ hasText: name })).toHaveCount(2, { timeout: 15_000 });
  const cls = tp.locator("#upcoming-exam-class");
  await expect(cls).toBeVisible();
  await cls.selectOption("1");
  await expect(tp.getByTestId("upcoming-exam").filter({ hasText: name })).toHaveCount(1);
  await expect(tp.getByTestId("upcoming-exam").filter({ hasText: name }).first()).toContainText("Class 1");
});

// ── 6. Menu order ──────────────────────────────────────────────────────────────────────────────────────────────────
test("E2E-TDY-7 Events is the last but one menu item for the super admin, the teacher and the parent; new items are present", async ({ page }) => {
  await openSuperAdmin(page);
  const sa = await menu(page);
  expect(sa).toContain("Trigger Notification");
  expect(sa[sa.length - 2]).toMatch(/Events/);
  const t = await makeTeacher({ classes: ["1"] });
  const tp = await page.context().newPage();
  await asTeacher(tp, t);
  const tm = await menu(tp);
  expect(tm).toContain("Upcoming Exams");
  expect(tm.indexOf("Upcoming Exams")).toBe(tm.indexOf("Exams") - 1);
  expect(tm[tm.length - 2]).toMatch(/Events/);
  const kid = await makeStudent({ class: "1", section: "A" });
  const pp = await page.context().newPage();
  await asParent(pp, kid, "1", "A");
  const pm = await menu(pp);
  expect(pm.indexOf("Upcoming Exams")).toBe(pm.indexOf("Academics") + 1);
  expect(pm[pm.length - 2]).toMatch(/Events/);
});
