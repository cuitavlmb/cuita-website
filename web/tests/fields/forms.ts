import type { Page, Locator } from "@playwright/test";

// FORM DRIVERS: how to reach every form in the app. The field crawler (tests/e2e/fields.spec.ts) opens each form,
// finds every field in it on the live page, and runs the field test matrix on all of them.
// `files` lists the source files whose <input>/<select>/<textarea> elements this form covers - the coverage gate
// (tests/fields/coverage.test.ts) fails if a source file with fields is not listed here or waived below.

export type Portal = "superadmin" | "public" | "login" | "teacher" | "parent" | "content" | "accountant";

export interface FormDriver {
  id: string;                         // used in the test ID, e.g. FLD-STU
  title: string;
  portal: Portal;
  files: string[];                    // source files covered (relative to src)
  open: (page: Page) => Promise<void>;                 // navigate + open the form
  container: (page: Page) => Locator;                  // the element that contains the form's fields
  close?: (page: Page) => Promise<void>;
}

export const modal = (page: Page) => page.locator(".fixed.inset-0").last();
export const main = (page: Page) => page.locator("main").first();
export const closeModal = async (page: Page) => {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const m = page.locator(".fixed.inset-0");
  if (await m.count()) {
    const cancel = m.last().getByRole("button", { name: /^(Cancel|Close)$/ });
    if (await cancel.count()) await cancel.first().click(); else await m.last().locator("button:has(svg)").first().click().catch(() => {});
    await page.waitForTimeout(300);
  }
};

export async function nav(page: Page, label: string) {
  await page.locator("aside button, nav button").filter({ hasText: label }).first().click();
  await page.waitForTimeout(900);
}
const clickBtn = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).first().click();

const openModalFrom = (navLabel: string, button: string | RegExp, tab?: string) => async (page: Page) => {
  await nav(page, navLabel);
  if (tab) { await clickBtn(page, tab); await page.waitForTimeout(500); }
  await clickBtn(page, button);
  await page.waitForTimeout(700);
};

export const CORE_FORMS: FormDriver[] = [
  { id: "FLD-STU", title: "Add Student form", portal: "superadmin", files: ["components/super-admin/StudentManagement.tsx", "components/shared/CurrencyInput.tsx"],
    open: openModalFrom("Students", "Add Student"), container: modal, close: closeModal },
  { id: "FLD-STUF", title: "Student list search and filters", portal: "superadmin", files: ["components/super-admin/StudentsSection.tsx"],
    open: async p => { await nav(p, "Students"); }, container: main },
  { id: "FLD-TCH", title: "Add Teacher form", portal: "superadmin", files: ["components/super-admin/TeacherManagement.tsx"],
    open: openModalFrom("Teachers", "Add Teacher"), container: modal, close: closeModal },
  { id: "FLD-STF", title: "Add Staff form", portal: "superadmin", files: ["components/super-admin/StaffManagement.tsx"],
    open: openModalFrom("Staffs", "Add Staff"), container: modal, close: closeModal },
  { id: "FLD-RTE", title: "Add Route form", portal: "superadmin", files: ["components/super-admin/TransportManagement.tsx"],
    open: openModalFrom("Transportation", "Add Route"), container: modal, close: closeModal },
  { id: "FLD-EVT", title: "Add Event form", portal: "superadmin", files: ["components/super-admin/EventsAndCalendar.tsx", "components/shared/ClassSectionDropdown.tsx"],
    open: openModalFrom("Events & Academic Calendar", "Add Event"), container: modal, close: closeModal },
  { id: "FLD-TTB", title: "Add Exam Timetable form (written + oral, subject rows)", portal: "superadmin", files: ["components/super-admin/ExamManagement.tsx"],
    open: async p => {
      await nav(p, "Exams"); await clickBtn(p, "Timetables"); await p.waitForTimeout(500); await clickBtn(p, "Add Timetable"); await p.waitForTimeout(600);
      const m = modal(p);
      await m.locator("select").nth(0).selectOption({ label: "SA-1" }).catch(() => {});
      await m.locator('input[type="radio"]').nth(1).check().catch(() => {});
      await m.locator("select").nth(1).selectOption({ index: 1 }).catch(() => {});      // class
      await p.waitForTimeout(300);
      await m.locator("select").nth(2).selectOption({ label: "All Sections" }).catch(() => {});
      await p.waitForTimeout(500);
    }, container: modal, close: closeModal },
  { id: "FLD-ACD", title: "Academics: add subject (name, marks/grade, oral)", portal: "superadmin", files: ["components/super-admin/AcademicsManagement.tsx"],
    open: async p => { await nav(p, "Academics"); await clickBtn(p, "Manage Subjects"); await p.waitForTimeout(500); await clickBtn(p, "Add New Subject"); await p.waitForTimeout(400); }, container: main },
  { id: "FLD-ATT", title: "Attendance filters", portal: "superadmin", files: ["components/super-admin/AttendanceManagement.tsx"],
    open: async p => { await nav(p, "Attendance"); }, container: main },
  { id: "FLD-FIN", title: "Finance filters", portal: "superadmin", files: ["components/super-admin/FinanceManagement.tsx"],
    open: async p => { await nav(p, "Finance Management"); }, container: main },
  { id: "FLD-RPT", title: "Reports filters", portal: "superadmin", files: ["components/super-admin/ReportsManagement.tsx"],
    open: async p => { await nav(p, "Reports"); }, container: main },
  { id: "FLD-LVE", title: "Leaves filters", portal: "superadmin", files: ["components/super-admin/LeaveManagement.tsx"],
    open: async p => { await nav(p, "Leaves"); }, container: main },
  { id: "FLD-ENQ", title: "Admission enquiries filters", portal: "superadmin", files: ["components/super-admin/Enquiries.tsx"],
    open: async p => { await nav(p, "Admission Enquiries"); }, container: main },
  { id: "FLD-FEE", title: "Fee structure filters", portal: "superadmin", files: ["components/super-admin/FeeStructureManagement.tsx"],
    open: async p => { await nav(p, "Fee Structure"); }, container: main },
  { id: "FLD-PUB", title: "Public enquiry form", portal: "public", files: ["components/public/Contact.tsx"],
    open: async p => { await p.goto("/"); await p.locator("#contact, form").first().scrollIntoViewIfNeeded().catch(() => {}); }, container: p => p.locator("form").first() },
  { id: "FLD-LGN-SA", title: "Super admin login form", portal: "login", files: ["app/super-admin-login/page.tsx"],
    open: async p => { await p.goto("/super-admin-login"); }, container: p => p.locator("form").first() },
  { id: "FLD-LGN-AC", title: "Accountant login form", portal: "login", files: ["app/admin-login/page.tsx"],
    open: async p => { await p.goto("/admin-login"); }, container: p => p.locator("form").first() },
  { id: "FLD-LGN-TC", title: "Teacher login form", portal: "login", files: ["app/teacher-login/page.tsx"],
    open: async p => { await p.goto("/teacher-login"); }, container: p => p.locator("form").first() },
  { id: "FLD-LGN-PA", title: "Parent login form", portal: "login", files: ["app/parent-login/page.tsx"],
    open: async p => { await p.goto("/parent-login"); }, container: p => p.locator("form").first() },
  { id: "FLD-LGN-CM", title: "Content manager login form", portal: "login", files: ["app/content-login/page.tsx"],
    open: async p => { await p.goto("/content-login"); }, container: p => p.locator("form").first() },
];

