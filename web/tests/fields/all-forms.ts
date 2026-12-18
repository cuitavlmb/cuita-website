import type { Page } from "@playwright/test";
import { CORE_FORMS, main, modal, closeModal, nav, type FormDriver } from "./forms";
import { ensureParentMessage, ensureProfileStudent, ensureTeacherUpcomingExams } from "./portals";

// Every other form in the app: the student profile tabs, the dashboard, Exams > Report Cards / Hall Tickets, the content
// manager sections, and the teacher and parent portals. Together with CORE_FORMS this covers every source file with fields.

const click = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).first().click();
const sideNav = async (page: Page, label: string) => {
  await page.locator("aside button, nav button").filter({ hasText: label }).first().click();
  await page.waitForTimeout(900);
};

// ---- student profile ---------------------------------------------------------------------------------------
async function openProfile(page: Page, tab: string) {
  const name = await ensureProfileStudent();
  await nav(page, "Students");
  await page.getByPlaceholder(/Search by name/).fill(name);
  await page.waitForTimeout(800);
  await click(page, "View");
  await page.waitForTimeout(1500);
  await page.locator("main").getByRole("button", { name: new RegExp(`^\\s*${tab}`, "i") }).first().click();
  await page.waitForTimeout(800);
}

// ---- content manager: open a section and switch every item into edit mode --------------------------------
const openContent = (label: string) => async (page: Page) => {
  await sideNav(page, label);
  for (let i = 0; i < 12; i++) {
    const edit = page.locator("main").getByRole("button", { name: /^Edit/ }).first();
    if (!(await edit.count())) break;
    await edit.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
};
const contentDriver = (id: string, title: string, label: string, file: string): FormDriver => ({
  id, title, portal: "content", files: [`components/content/${file}`], open: openContent(label), container: main,
});

// ---- change-password dialogs --------------------------------------------------------------------------------
const openChangePassword = async (page: Page) => { await click(page, /Change Password/); await page.waitForTimeout(600); };
const cancelDialog = async (page: Page) => { await closeModal(page); };

export const MORE_FORMS: FormDriver[] = [
  // student profile (one source file, four tabs)
  { id: "FLD-PRF", title: "Student profile: inline editing of the personal details", portal: "superadmin", files: ["components/super-admin/StudentProfile.tsx"],
    open: async p => { await openProfile(p, "Profile"); await click(p, /^Edit/); await p.waitForTimeout(600); }, container: main },
  { id: "FLD-PRF-FEE", title: "Student profile: Fee & Payment (record a payment)", portal: "superadmin", files: [],
    open: async p => { await openProfile(p, "Fee"); await click(p, "Make Payment"); await p.waitForTimeout(2000);
      // both fee heads ticked, so each one can be unticked (the form always keeps at least one head selected)
      if (await p.getByRole("button", { name: "Select All" }).count()) await click(p, "Select All"); await p.waitForTimeout(300); }, container: main },
  { id: "FLD-PRF-RCP", title: "Student profile: Receipts (fee selection)", portal: "superadmin", files: [],
    open: async p => { await openProfile(p, "Receipts"); }, container: main },

  // super admin shell and dashboard
  { id: "FLD-ACC", title: "Super admin: Change Username / Password (username form)", portal: "superadmin", files: ["components/super-admin/AccountSettings.tsx"],
    open: async p => { await nav(p, "Change Username/Password"); }, container: main },
  { id: "FLD-ACC-PW", title: "Super admin: Change Username / Password (password form)", portal: "superadmin", files: [],
    open: async p => { await nav(p, "Change Username/Password"); await click(p, "Change Password"); await p.waitForTimeout(400); }, container: main },

  { id: "FLD-SHELL", title: "Sidebar module search", portal: "superadmin", files: ["components/super-admin/DashboardShell.tsx"],
    open: async p => { await nav(p, "Dashboard"); }, container: p => p.locator("aside").first() },
  { id: "FLD-SHELL-AC", title: "Accountant: change password dialog", portal: "accountant", files: [],
    open: openChangePassword, container: modal, close: cancelDialog },
  { id: "FLD-DASH", title: "Dashboard: student list search and class/section filters", portal: "superadmin", files: ["components/super-admin/DashboardOverview.tsx"],
    open: async p => { await nav(p, "Dashboard"); await p.getByText("Total Students", { exact: true }).first().click(); await p.waitForTimeout(900); }, container: main },
  { id: "FLD-RCD", title: "Exams > Report Cards", portal: "superadmin", files: ["components/super-admin/ReportCardTab.tsx"],
    open: async p => { await nav(p, "Exams"); await click(p, "Report Cards"); await p.waitForTimeout(700); }, container: main },
  { id: "FLD-HTK", title: "Exams > Hall Tickets", portal: "superadmin", files: ["components/super-admin/HallTicketTab.tsx"],
    open: async p => { await nav(p, "Exams"); await click(p, "Hall Tickets"); await p.waitForTimeout(700); }, container: main },

  // content manager
  contentDriver("FLD-CMS-BR", "Content manager: Branding", "Branding", "BrandingSectionEditor.tsx"),
  contentDriver("FLD-CMS-HERO", "Content manager: Home Page", "Home Page", "HeroSectionEditor.tsx"),
  contentDriver("FLD-CMS-ABT", "Content manager: About", "About", "AboutSectionEditor.tsx"),
  contentDriver("FLD-CMS-INS", "Content manager: Institutions", "Institutions", "InstitutionsSectionEditor.tsx"),
  contentDriver("FLD-CMS-LDR", "Content manager: Leadership", "Leadership", "LeadershipSectionEditor.tsx"),
  contentDriver("FLD-CMS-WHY", "Content manager: Why Choose Us", "Why Choose Us", "WhyChooseUsSectionEditor.tsx"),
  contentDriver("FLD-CMS-CNT", "Content manager: Contact Info", "Contact Info", "ContactSectionEditor.tsx"),

  // teacher portal
  { id: "FLD-THW", title: "Teacher: Home Work (class, section, date, homework text)", portal: "teacher", files: ["components/teacher/TeacherHomework.tsx", "components/shared/MediaKit.tsx"],
    open: async p => {
      await sideNav(p, "Home Work");
      const sel = p.locator("main select");
      await sel.nth(0).selectOption({ label: "Class 1" }); await p.waitForTimeout(400);
      await sel.nth(1).selectOption({ index: 1 }); await p.waitForTimeout(1000);
      await p.locator("main").getByText("English", { exact: true }).first().click(); await p.waitForTimeout(500);
    }, container: main },
  { id: "FLD-GAL", title: "Gallery: an album's Add photos / videos (office)", portal: "superadmin", files: ["components/shared/Gallery.tsx"],
    open: async p => { await nav(p, "Gallery"); await p.waitForTimeout(800); await p.getByTestId("gallery-album").first().click(); await p.waitForTimeout(800); }, container: main },
  { id: "FLD-TMSG", title: "Teacher: Messages (reply to a parent)", portal: "teacher", files: ["components/teacher/TeacherMessages.tsx"],
    open: async p => { await ensureParentMessage(); await sideNav(p, "Messages"); await p.locator("main").getByRole("button", { name: /Reply/i }).first().click().catch(() => {}); await p.waitForTimeout(500); }, container: main },
  { id: "FLD-TUE", title: "Teacher: Upcoming Exams class filter", portal: "teacher", files: ["components/teacher/TeacherUpcomingExams.tsx"],
    open: async p => { await ensureTeacherUpcomingExams(); await sideNav(p, "Upcoming Exams"); await p.waitForTimeout(800); }, container: main },
  { id: "FLD-TLV", title: "Teacher: apply for leave", portal: "teacher", files: ["components/shared/ApplyLeaveForm.tsx", "components/shared/LeaveSessionPicker.tsx"],
    open: async p => { await sideNav(p, "Leaves"); }, container: main },
  { id: "FLD-TPW", title: "Teacher: change password dialog", portal: "teacher", files: ["components/teacher/TeacherDashboardShell.tsx"],
    open: openChangePassword, container: modal, close: cancelDialog },

  // expense reminders (with the 12-hour time box), salary, staff attendance
  { id: "FLD-EXP", title: "Finance > Expenditure > Expense Reminder (12-hour reminder time)", portal: "superadmin", files: ["components/super-admin/ExpenseReminders.tsx", "components/shared/TimeInput12.tsx"],
    open: async p => { await nav(p, "Finance Management"); await click(p, "Expenditure"); await p.waitForTimeout(500); await click(p, "Expense Reminder"); await p.waitForTimeout(600); }, container: main },
  { id: "FLD-TRG", title: "Trigger Notification > Pending Fee Reminder: Class / Section", portal: "superadmin", files: ["components/super-admin/TriggerNotification.tsx"],
    open: async p => {
      await nav(p, "Trigger Notification"); await p.waitForTimeout(500);
      await click(p, /Pending Fee Reminder/); await p.waitForTimeout(800);
      await p.locator("#trg-class").selectOption({ label: "Class 1" }); await p.waitForTimeout(800);   // shows the Section filter too
    }, container: main },
  { id: "FLD-SAL", title: "Salary: search", portal: "superadmin", files: ["components/super-admin/SalaryManagement.tsx"],
    open: async p => { await nav(p, "Salary"); await p.waitForTimeout(700); }, container: main },
  { id: "FLD-TAT", title: "Teacher/Staff Attendance: filters and marks", portal: "superadmin", files: ["components/super-admin/TeacherAttendance.tsx"],
    open: async p => { await nav(p, "Teacher/Staff Attendance"); await p.waitForTimeout(700); }, container: main },

  // the Kannada certificates' details form and the teacher's service letter form
  { id: "FLD-CRT", title: "Student profile > Documents: Kannada certificate details", portal: "superadmin", files: ["components/super-admin/CertificateDialog.tsx"],
    open: async p => {
      await openProfile(p, "Documents");
      const card = p.locator("main div").filter({ hasText: /Rural Candidate Study Certificate/ }).filter({ has: p.getByRole("button", { name: "Download" }) }).last();
      await card.getByRole("button", { name: "Download" }).click();
      await p.getByRole("dialog").waitFor({ timeout: 15000 });
    }, container: p => p.getByRole("dialog").first(), close: cancelDialog },
  { id: "FLD-LTR", title: "Teachers > View > Service / Experience Letter", portal: "superadmin", files: ["components/super-admin/TeacherLetterDialog.tsx"],
    open: async p => {
      await nav(p, "Teachers");
      await p.locator("main").getByTitle("View").first().click();
      await p.waitForTimeout(700);
      await click(p, "Service Letter");
      await p.getByRole("dialog", { name: /Service/ }).waitFor({ timeout: 15000 });
    }, container: p => p.getByRole("dialog", { name: /Service/ }).first(), close: cancelDialog },

  // parent portal
  { id: "FLD-PHW", title: "Parent: Home Work date", portal: "parent", files: ["components/parent/ParentHomework.tsx"],
    open: async p => { await sideNav(p, "Home Work"); }, container: main },
  { id: "FLD-PMSG", title: "Parent: Remarks & Complaints (send a message)", portal: "parent", files: ["components/parent/ParentMessages.tsx"],
    open: async p => { await sideNav(p, "Remarks"); await click(p, "My Messages"); await p.waitForTimeout(500); }, container: main },
  { id: "FLD-PLV", title: "Parent: apply for leave", portal: "parent", files: ["components/parent/ParentLeaves.tsx", "components/shared/LeaveSessionPicker.tsx"],
    open: async p => { await sideNav(p, "Leaves"); }, container: main },
  { id: "FLD-PPW", title: "Parent: change password dialog", portal: "parent", files: ["components/parent/ParentDashboardShell.tsx"],
    open: openChangePassword, container: modal, close: cancelDialog },
];

export const FORMS: FormDriver[] = [...CORE_FORMS, ...MORE_FORMS];
// Nothing is waived any more: every source file with form fields has a driver.
export const WAIVED_FILES: Record<string, string> = {};
