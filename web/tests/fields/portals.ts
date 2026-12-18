import type { Page } from "@playwright/test";
import { cookieFor, superAdminSession, contentSession, teacherSession, parentSession, accountantSession } from "../helpers/session";
import { BASE } from "../helpers/env";
import { makeStudent, makeTeacher } from "../helpers/fixtures";
import { post } from "../helpers/api";
import { count, db } from "../helpers/db";

// Signs a browser page in to the portal a form driver needs. The portals keep "logged in" only in localStorage, so this sets
// the same value the login page would, creating the people it needs (teacher, child, accountant) through the API.
export type PortalName = "superadmin" | "public" | "login" | "teacher" | "parent" | "content" | "accountant";

const cache: { teacher?: { id: number; name: string; teacherId: string }; child?: { id: number; name: string; fatherPhone: string }; acct?: number } = {};

export async function bootstrapPortal(page: Page, portal: PortalName) {
  if (portal === "public" || portal === "login") { await page.goto("/"); return; }
  if (portal === "superadmin") {
    await ensureProfileStudent();   // must exist before the page loads its student list
    await page.context().addCookies([await cookieFor(superAdminSession, BASE)]);
    // overdue reminders of the real school data (this database is a copy) would cover the page header with a banner
    await page.route("**/api/super-admin/expense-reminders/due", route => route.fulfill({ json: { reminders: [] } }));
    await page.addInitScript(() => { try { localStorage.setItem("superAdminLoggedIn", "true"); } catch { /* ignore */ } });
    await page.goto("/super-admin");
    await page.locator("main").first().waitFor({ state: "visible", timeout: 30_000 });
    await page.waitForTimeout(1500);
    return;
  }
  if (portal === "content") {
    await page.context().addCookies([await cookieFor(contentSession, BASE)]);
    await page.addInitScript(() => localStorage.setItem("contentUser", JSON.stringify({ name: "Content", username: "content" })));
    await page.goto("/content");
    await page.waitForTimeout(2500);
    return;
  }
  if (portal === "accountant") {
    if (!cache.acct) { const r = await post("/api/super-admin/staff", { name: "ZZTEST Crawler Acct", role: "Accountant", phone: "9555555555" }); cache.acct = r.json.id; }
    await page.context().addCookies([await cookieFor(accountantSession(cache.acct as number, "ZZTEST Crawler Acct"), BASE)]);
    await page.addInitScript(id => localStorage.setItem("accountantUser", JSON.stringify({ name: "ZZTEST Crawler Acct", username: "x", role: "accountant", staffDbId: id })), cache.acct);
    await page.goto("/admin");
    await page.locator("aside, nav").first().waitFor({ state: "visible", timeout: 30_000 });
    await page.waitForTimeout(1500);
    return;
  }
  if (portal === "teacher") {
    cache.teacher ??= await makeTeacher({ name: "ZZTEST Crawler Teacher", classes: ["1"], classTeacherFor: [{ classId: "1", section: "A" }] });
    await page.context().addCookies([await cookieFor(teacherSession(cache.teacher), BASE)]);
    await page.addInitScript(t => localStorage.setItem("teacherUser", JSON.stringify({ name: t.name, username: t.teacherId, teacherDbId: t.id, teacherId: t.teacherId, subject: "English", school: "CUITA School" })), cache.teacher);
    await page.goto("/teacher");
    await page.waitForTimeout(3000);
    return;
  }
  if (portal === "parent") {
    cache.child ??= await makeStudent({ name: "ZZTEST Crawler Child", class: "1", section: "A", tuitionFee: 5000 });
    await page.context().addCookies([await cookieFor(parentSession(cache.child.fatherPhone), BASE)]);
    await page.addInitScript(s => localStorage.setItem("parentUser", JSON.stringify({ name: "ZZTEST Father", phone: s.fatherPhone, childId: s.id, childName: s.name, class: "1", section: "A", siblingCount: 1 })), cache.child);
    await page.goto("/parent");
    await page.waitForTimeout(3000);
    return;
  }
}

// A parent message so the teacher's Messages screen has something to reply to
export async function ensureParentMessage() {
  cache.child ??= await makeStudent({ name: "ZZTEST Crawler Child", class: "1", section: "A", tuitionFee: 5000 });
  await post("/api/parent/messages", { studentId: cache.child.id, parentPhone: cache.child.fatherPhone, subject: "ZZTEST subject", message: "ZZTEST hello teacher" });
}

// A student the profile crawler can open
export async function ensureProfileStudent(): Promise<string> {
  // two pending fee heads: the payment form never lets the last selected head be unticked (by design)
  const name = "ZZTEST Profile Fees";
  if (!count("students", "name = ?", name)) await makeStudent({ name, class: "1", section: "A", tuitionFee: 5000, sportsFee: 800 });
  return name;
}

// Upcoming exams in two of the crawler teacher's classes, so the teacher's Upcoming Exams shows its Class dropdown
// (it is only there when exams cover more than one class).
export async function ensureTeacherUpcomingExams() {
  if (!cache.teacher) return;
  db().prepare("INSERT OR IGNORE INTO teacher_classes (teacher_id, class_id) VALUES (?, '2')").run(cache.teacher.id);
  for (const classNum of ["1", "2"]) {
    if (count("exam_timetables", "exam_name = 'ZZTEST Upcoming' AND class_num = ?", classNum)) continue;
    await post("/api/super-admin/exam-timetables", { examName: "ZZTEST Upcoming", examMode: "written", scope: "class", classNum, startDate: "2098-06-01", endDate: "2098-06-02",
      entries: [{ subject: "English", date: "2098-06-01", startTime: "09:30", endTime: "12:00", maxMarks: 50 }] });
  }
}
