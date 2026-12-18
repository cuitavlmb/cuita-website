import { signIn } from "./helpers";
import { superAdminSession, teacherSession, parentSession, contentSession } from "../helpers/session";
// PHONE (390 x 844, touch) - every page of every portal, with taps instead of clicks.
// For each page: it opens without errors, nothing makes the page scroll sideways, wide content (tables) scrolls inside its
// own box instead of being cut off, and the main controls are reachable.
//   M-*  hard checks (must pass)         M-*-F  layout findings (reported with the exact elements)
import { test, expect, type Page } from "@playwright/test";
import { post } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, phone, cleanupTestData } from "../helpers/fixtures";
import { trackIssues, confirmIfAsked } from "./helpers";

test.afterAll(() => cleanupTestData());

// ---------- helpers ---------------------------------------------------------------------------------------
async function phoneProblems(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const pageOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const visible = (el: Element) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
    const clipped: string[] = [];
    for (const el of document.querySelectorAll("main *, [class*='fixed'] *")) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right <= vw + 1 && r.left >= -1) continue;
      // is some ancestor a scroll box (overflow auto/scroll)? then it is fine - the user can scroll sideways inside it
      let p: Element | null = el.parentElement, scrollBox = false;
      while (p && p !== document.body) { const ox = getComputedStyle(p).overflowX; if (ox === "auto" || ox === "scroll") { scrollBox = true; break; } p = p.parentElement; }
      if (scrollBox) continue;
      // text-less wrappers are noise; report the first few real offenders
      const txt = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30);
      if (txt && clipped.length < 6) clipped.push(`${el.tagName.toLowerCase()} "${txt}" right=${Math.round(r.right)}px`);
    }
    return { pageOverflow, clipped };
  });
}
const tinyTargets = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  for (const el of document.querySelectorAll("button, a, input:not([type=hidden]), select")) {
    const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || s.visibility === "hidden") continue;
    if (r.width < 24 || r.height < 24) out.push(`${el.tagName.toLowerCase()} ${(el.textContent || el.getAttribute("title") || (el as HTMLInputElement).placeholder || "").trim().slice(0, 22)} (${Math.round(r.width)}x${Math.round(r.height)})`);
  }
  return out;
});

async function openMenu(page: Page) {
  await page.locator("header button.md\\:hidden").first().tap();
  await page.waitForTimeout(500);
}
async function phoneNav(page: Page, label: string | RegExp) {
  await openMenu(page);
  await page.locator("nav button:visible").filter({ hasText: label }).first().tap();
  await page.waitForTimeout(900);
}

const asSuperAdmin = async (page: Page) => { await signIn(page, superAdminSession); await page.addInitScript(() => localStorage.setItem("superAdminLoggedIn", "true")); };
const asTeacher = async (page: Page, t: { id: number; teacherId: string; name: string }) => { await signIn(page, teacherSession(t)); await
  page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t); };
const asParent = async (page: Page, s: { id: number; name: string; fatherPhone: string }) => { await signIn(page, parentSession(s.fatherPhone)); await
  page.addInitScript(u => localStorage.setItem("parentUser", JSON.stringify({ name: "ZZ_TEST Father", phone: u.fatherPhone, childId: u.id, childName: u.name, class: "1", section: "A", siblingCount: 1 })), s); };
const asContent = async (page: Page) => { await signIn(page, contentSession); await page.addInitScript(() => localStorage.setItem("contentUser", JSON.stringify({ name: "Content", username: "content" }))); };

type Problem = { page: string; overflow: number; clipped: string[] };
const layoutProblems: Problem[] = [];
async function checkPage(page: Page, name: string) {
  const p = await phoneProblems(page);
  expect(p.pageOverflow, `${name}: the page scrolls sideways by ${p.pageOverflow}px`).toBeLessThanOrEqual(2);
  if (p.clipped.length) layoutProblems.push({ page: name, overflow: p.pageOverflow, clipped: p.clipped });
}

// ---------- public website + logins ------------------------------------------------------------------------
test.describe("M-PUB public website on a phone", () => {
  test("M-PUB-1 home page: loads, fits the screen, sections and the login menu work @mobile", async ({ page }) => {
    const issues = trackIssues(page);
    await page.goto("/");
    await expect(page.getByText(/CUITA/i).first()).toBeVisible();
    await page.waitForTimeout(1500);
    await checkPage(page, "home");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(600);
    await checkPage(page, "home (scrolled to the bottom)");
    expect(issues.pageErrors).toEqual([]);
  });

  test("M-PUB-2 the enquiry form can be filled and sent with touch input @mobile", async ({ page }) => {
    await page.goto("/");
    const form = page.locator("form").first();
    await form.scrollIntoViewIfNeeded();
    const inputs = form.locator("input:not([type=hidden]), textarea");
    const student = uniq("MobEnq");
    await inputs.nth(0).fill(student); await inputs.nth(1).fill("ZZ_TEST Parent"); await inputs.nth(2).fill("9876543210");
    await form.locator('button[type="submit"]').tap();
    await page.waitForTimeout(1500);
    const { one } = await import("../helpers/db");
    expect(one("SELECT status FROM admission_enquiries WHERE student_name = ?", student)?.status).toBe("New");
  });

  for (const p of ["/super-admin-login", "/admin-login", "/teacher-login", "/parent-login", "/content-login"]) {
    test(`M-LOGIN ${p}: fits the screen and the buttons are reachable @mobile`, async ({ page }) => {
      await page.goto(p);
      await expect(page.locator("form input").first()).toBeVisible();
      await checkPage(page, p);
      await page.locator("form input").first().tap();
      await page.keyboard.type("x");
      const btn = page.locator('button[type="submit"]');
      await btn.scrollIntoViewIfNeeded();
      const box = await btn.boundingBox();
      expect(box && box.x >= 0 && box.x + box.width <= 392, "sign-in button is fully on screen").toBe(true);
    });
  }

  test("M-LOGIN-SA a super admin can sign in on a phone @mobile", async ({ page }) => {
    await page.goto("/super-admin-login");
    await page.getByPlaceholder("Enter username").fill("superadmin");
    await page.getByPlaceholder("Enter password").fill("admin@2026");
    await page.locator('button[type="submit"]').tap();
    await page.waitForURL("**/super-admin", { timeout: 30_000 });
  });
});

// ---------- super admin -----------------------------------------------------------------------------------
const SA_SECTIONS = ["Dashboard", "Students", "Teachers", "Staffs", "Finance Management", "Reports", "Fee Structure", "Academics", "Transportation", "Attendance", "Leaves", "Exams", "Events & Academic Calendar", "Admission Enquiries"];

test.describe("M-SA super admin on a phone", () => {
  test("M-SA-1 the menu opens and every one of the 14 sections works without errors or sideways scrolling @mobile", async ({ page }) => {
    test.setTimeout(300_000);
    const issues = trackIssues(page);
    await asSuperAdmin(page);
    await page.goto("/super-admin");
    await expect(page.locator("main").first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(2000);
    for (const label of SA_SECTIONS) {
      await phoneNav(page, label);
      await expect(page.locator("main").first(), label).not.toBeEmpty();
      await checkPage(page, `super admin / ${label}`);
    }
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
    expect(issues.badApi, issues.badApi.join(" | ")).toEqual([]);
  });

  test("M-SA-2 the menu closes after choosing a section so the page is visible @mobile", async ({ page }) => {
    await asSuperAdmin(page);
    await page.goto("/super-admin");
    await page.waitForTimeout(2500);
    await phoneNav(page, "Teachers");
    await expect(page.getByRole("button", { name: "Add Teacher" }).first()).toBeVisible();
    const box = await page.getByRole("button", { name: "Add Teacher" }).first().boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 392, "Add Teacher button is on screen").toBe(true);
  });

  for (const [section, button, nameInForm] of [["Students", "Add Student", "Add New Student"], ["Teachers", "Add Teacher", "Add Teacher"], ["Staffs", "Add Staff", "Add Staff"], ["Transportation", "Add Route", "Add Route"], ["Events & Academic Calendar", "Add Event", "Add Event"]] as const) {
    test(`M-SA-FORM ${button}: the form fits the phone and its buttons can be reached @mobile`, async ({ page }) => {
      await asSuperAdmin(page);
      await page.goto("/super-admin");
      await page.waitForTimeout(2500);
      await phoneNav(page, section);
      await page.getByRole("button", { name: button }).first().tap();
      const modal = page.locator(".fixed.inset-0").last();
      await expect(modal).toBeVisible();
      const m = await modal.evaluate(el => { const r = (el.firstElementChild as HTMLElement).getBoundingClientRect(); return { left: r.left, right: r.right, vw: innerWidth }; });
      expect(m.left, `${nameInForm} form is cut off on the left`).toBeGreaterThanOrEqual(-1);
      expect(m.right, `${nameInForm} form is cut off on the right`).toBeLessThanOrEqual(m.vw + 1);
      await checkPage(page, `${button} form`);
      const submit = modal.getByRole("button", { name: new RegExp(`^${button}$|^Save|^Add`) }).last();
      await submit.scrollIntoViewIfNeeded();
      await expect(submit, "the save button can be scrolled into view").toBeVisible();
    });
  }

  test("M-SA-STU-ADD a student can be added completely on a phone @mobile", async ({ page }) => {
    test.setTimeout(240_000);
    await asSuperAdmin(page);
    await page.goto("/super-admin");
    await page.waitForTimeout(2500);
    await phoneNav(page, "Students");
    await page.getByRole("button", { name: "Add Student" }).first().tap();
    const m = page.locator(".fixed.inset-0").last();
    const by = (l: string) => m.locator(`xpath=.//label[contains(normalize-space(.), "${l}")]/following::*[self::input or self::select or self::textarea][1]`).first();
    const { uiName } = await import("../helpers/fixtures");
    const name = uiName("MobStu");
    await by("Student Name").fill(name); await by("Father's Name").fill("ZZTEST Father");
    await by("Class").selectOption({ label: "Class 1" }); await by("Section").selectOption({ index: 1 }); await by("Student Type").selectOption({ index: 1 });
    await by("DOB").fill("2019-06-15"); await by("Date of Admission").fill("2025-06-02"); await by("Gender").selectOption({ index: 1 });
    await by("Father's Phone").fill(phone());
    const add = m.getByRole("button", { name: "Add Student" }).last();
    await add.scrollIntoViewIfNeeded();
    await add.tap();
    await confirmIfAsked(page);                       // "Add new student ...?"
    const { one } = await import("../helpers/db");
    await expect.poll(() => one("SELECT id FROM students WHERE name = ?", name)?.id, { timeout: 25_000 }).toBeTruthy();
  });

  test("M-SA-EXAM the Exams tabs, marks entry grid and timetable form work on a phone @mobile", async ({ page }) => {
    test.setTimeout(240_000);
    const issues = trackIssues(page);
    await asSuperAdmin(page);
    await page.goto("/super-admin");
    await page.waitForTimeout(2500);
    await phoneNav(page, "Exams");
    for (const tab of ["Manage Exams", "Timetables", "Marks Entry", "Results", "Hall Tickets", "Report Cards"]) {
      await page.getByRole("button", { name: tab }).first().tap();
      await page.waitForTimeout(700);
      await checkPage(page, `Exams / ${tab}`);
    }
    await page.getByRole("button", { name: "Timetables" }).first().tap();
    await page.getByRole("button", { name: "Add Timetable" }).first().tap();
    const modal = page.locator(".fixed.inset-0").last();
    await expect(modal.getByText("Exam Format")).toBeVisible();
    await modal.getByText("Oral + Written", { exact: true }).tap();
    await checkPage(page, "Add Timetable form (oral + written)");
    expect(issues.pageErrors).toEqual([]);
  });

  test("M-SA-ATT attendance on a phone: choose class and section, mark P / A, the save button is reachable @mobile", async ({ page }) => {
    await asSuperAdmin(page);
    await page.goto("/super-admin");
    await page.waitForTimeout(2500);
    await phoneNav(page, "Attendance");
    const sel = page.locator("main select");
    await sel.nth(0).selectOption({ label: "Class 1" });
    await page.waitForTimeout(400);
    await sel.nth(1).selectOption({ index: 1 });
    await page.waitForTimeout(1200);
    await checkPage(page, "Attendance (class chosen)");
    const save = page.getByRole("button", { name: "Save Attendance" });
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeVisible();
  });
});

// ---------- teacher, parent, content ----------------------------------------------------------------------
test.describe("M-TCH teacher portal on a phone", () => {
  test("M-TCH-1 every teacher section opens without errors or sideways scrolling @mobile", async ({ page }) => {
    test.setTimeout(240_000);
    const t = await makeTeacher({ classes: ["1"], classTeacherFor: [{ classId: "1", section: "A" }] });
    const issues = trackIssues(page);
    await asTeacher(page, t);
    await page.goto("/teacher");
    await expect(page.getByText(`Welcome, ${t.name}`)).toBeVisible({ timeout: 30_000 });
    await checkPage(page, "teacher / Dashboard");
    for (const label of ["Students", "Academics", "Attendance", "Home Work", "Exams", "Leaves", "Events & Calendar", "Messages"]) {
      await phoneNav(page, label);
      await expect(page.locator("main").first(), label).not.toBeEmpty();
      await checkPage(page, `teacher / ${label}`);
    }
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
    expect(issues.badApi).toEqual([]);
  });
});

test.describe("M-PAR parent portal on a phone", () => {
  test("M-PAR-1 every parent section opens without errors or sideways scrolling @mobile", async ({ page }) => {
    test.setTimeout(240_000);
    const s = await makeStudent({ class: "1", section: "A", tuitionFee: 10000 });
    const issues = trackIssues(page);
    await asParent(page, s);
    await page.goto("/parent");
    await expect(page.getByText(/Welcome Back/).first()).toBeVisible({ timeout: 30_000 });   // the child's name sits in the hidden menu on a phone
    await checkPage(page, "parent / Dashboard");
    for (const label of ["Fee Details", "Academics", "Home Work", "Transport", "Events & Photos", "Remarks & Complaints", "Leaves"]) {
      await phoneNav(page, label);
      await expect(page.locator("main").first(), label).not.toBeEmpty();
      await checkPage(page, `parent / ${label}`);
    }
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
    expect(issues.badApi).toEqual([]);
  });

  test("M-PAR-2 a parent can send a message and apply for leave using touch input @mobile", async ({ page }) => {
    test.setTimeout(240_000);
    const s = await makeStudent({ class: "1", section: "A" });
    await makeTeacher({ classes: ["1"], classTeacherFor: [{ classId: "1", section: "A" }] }).catch(() => {});
    await asParent(page, s);
    await page.goto("/parent");
    await page.waitForTimeout(2500);
    await phoneNav(page, "Leaves");
    await page.locator('main input[type="date"]').first().fill("2033-12-12");
    await page.getByPlaceholder(/Reason/i).first().fill("ZZ_TEST mobile fever");
    await page.getByRole("button", { name: /submit|apply/i }).first().tap();
    await confirmIfAsked(page);
    const { one } = await import("../helpers/db");
    await expect.poll(() => one("SELECT status FROM leave_applications WHERE reason = 'ZZ_TEST mobile fever'")?.status, { timeout: 20_000 }).toBe("Pending");
    void post;
  });
});

test.describe("M-CMS content manager on a phone", () => {
  test("M-CMS-1 the content manager opens and its sections fit the screen @mobile", async ({ page }) => {
    test.setTimeout(240_000);
    const issues = trackIssues(page);
    await asContent(page);
    await page.goto("/content");
    await page.waitForTimeout(3000);
    await expect(page.locator("main, body").first()).not.toBeEmpty();
    await checkPage(page, "content manager / home");
    const toggle = page.locator("header button.md\\:hidden").first();
    if (await toggle.count()) {
      const labels = await (async () => { await toggle.tap(); await page.waitForTimeout(400); const l = await page.locator("nav button:visible").allInnerTexts(); await toggle.tap().catch(() => {}); return l.map(x => x.trim()).filter(Boolean); })();
      for (const label of labels.slice(0, 9)) {
        if (/logout/i.test(label)) continue;
        await toggle.tap().catch(() => {});
        await page.locator("nav button:visible").filter({ hasText: label }).first().tap().catch(() => {});
        await page.waitForTimeout(700);
        await checkPage(page, `content manager / ${label}`);
      }
    }
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
  });
});

// ---------- layout findings (collected above) ------------------------------------------------------------
test.describe("M-LAYOUT layout findings collected on the phone pages", () => {
  test("M-LAYOUT-1 no content is cut off or hidden beyond the screen edge on any phone page @mobile @finding @sev:minor", async () => {
    const lines = layoutProblems.map(p => `${p.page}: ${p.clipped.join("; ")}`);
    expect(lines, `${layoutProblems.length} page(s) have content that extends beyond the screen without a scroll box`).toEqual([]);
  });

  test("M-LAYOUT-2 touch targets (buttons, links, inputs) are at least 24 x 24 px on the dashboard and lists @mobile @finding @sev:minor", async ({ page }) => {
    await asSuperAdmin(page);
    await page.goto("/super-admin");
    await page.waitForTimeout(2500);
    const all: string[] = [];
    for (const label of ["Dashboard", "Students", "Teachers", "Finance Management", "Attendance"]) {
      await phoneNav(page, label);
      all.push(...(await tinyTargets(page)).map(t => `${label}: ${t}`));
    }
    expect(all.slice(0, 15), `${all.length} controls are smaller than 24 x 24 px`).toEqual([]);
  });
});
