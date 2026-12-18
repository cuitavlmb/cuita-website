// Salary (super admin only, Make a Payment -> expenditure), Teacher/Staff Attendance switch, Expense Reminder, and the teacher's My Attendance.
import { test, expect, type Page } from "@playwright/test";
import { get, post, patch } from "../helpers/api";
import { db } from "../helpers/db";
import { makeTeacher, makeStaff, cleanupTestData } from "../helpers/fixtures";
import { signIn, openSuperAdmin, confirmIfAsked } from "./helpers";
import { teacherSession, accountantSession } from "../helpers/session";
import { payMonth, schoolDate } from "../../src/lib/salary";

test.afterAll(() => cleanupTestData());

const side = (page: Page, label: string | RegExp) => page.locator("aside button, nav button").filter({ hasText: label }).first();
const M = payMonth();
const dayOf = (n: number) => `${M.key}-${String(n).padStart(2, "0")}`;
const dialog = (page: Page) => page.locator(".fixed.inset-0").last();

test.describe("E2E-SAL salary, staff attendance, reminders", () => {
  test("E2E-SAL-1 Salary is in the super admin's menu, shows last month, and Make a Payment turns the row Paid and adds the expenditure", async ({ page }) => {
    const t = await makeTeacher({ salary: 30000 });
    for (const d of [3, 4, 5]) await post("/api/super-admin/teacher-attendance", { date: dayOf(d), markedBy: "t", entries: [{ teacherId: t.id, status: "Absent" }] });
    await openSuperAdmin(page);
    await side(page, /^Salary$/).click();
    await expect(page.getByText(`Salary — ${M.label}`)).toBeVisible({ timeout: 15_000 });
    await page.getByPlaceholder("Name or role…").fill(t.name);
    const row = page.locator("tbody tr").filter({ hasText: t.name });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Pending");
    await expect(row).toContainText("₹30,000");                      // actual
    await row.getByRole("button", { name: "Make a Payment" }).click();
    await expect(dialog(page)).toContainText(t.name);
    await dialog(page).getByRole("button", { name: /^Pay ₹/ }).click();
    await expect(row).toContainText("Paid", { timeout: 15_000 });
    await expect(row.getByRole("button", { name: /^Paid/ })).toBeDisabled();
    const exps = (await get("/api/super-admin/expenditures")).json.expenditures;
    expect(exps.some((e: any) => e.paid_to === t.name && e.category === "Staff & Salary")).toBe(true);
  });

  test("E2E-SAL-2 an accountant has no Salary menu", async ({ page }) => {
    await signIn(page, accountantSession(1));
    await page.addInitScript(() => localStorage.setItem("accountantUser", JSON.stringify({ name: "ZZ_TEST Acct", username: "x", role: "accountant", staffDbId: 1 })));
    await page.goto("/admin");
    await expect(page.locator("aside, nav").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("aside button").filter({ hasText: /^Salary$/ })).toHaveCount(0);
    await expect(page.locator("aside button").filter({ hasText: "Teacher/Staff Attendance" })).toHaveCount(1);
  });

  test("E2E-SAL-3 Teacher/Staff Attendance has a Staff switch that lists staff members", async ({ page }) => {
    const s = await makeStaff();
    await openSuperAdmin(page);
    await side(page, "Teacher/Staff Attendance").click();
    await page.getByRole("button", { name: "Staff", exact: true }).click();
    await page.getByPlaceholder("Name or ID…").fill(s.name);
    await expect(page.getByText(s.name).first()).toBeVisible({ timeout: 15_000 });
  });

  test("E2E-SAL-7 Absent asks full day or half day: Half day shows HA and saves Half Day Absent", async ({ page }) => {
    const s = await makeStaff();
    const date = schoolDate();
    await openSuperAdmin(page);
    await side(page, "Teacher/Staff Attendance").click();
    await page.getByRole("button", { name: "Staff", exact: true }).click();
    await page.getByPlaceholder("Name or ID…").fill(s.name);
    // the row of this staff member (found by the P button, which stays; the A button becomes HA once chosen)
    const row = page.locator("main div.flex.items-center").filter({ hasText: s.name }).filter({ has: page.getByRole("button", { name: "P", exact: true }) }).last();
    await expect(row).toBeVisible({ timeout: 15_000 });
    // a day may already be saved for other staff: unlock it first
    const edit = page.getByRole("button", { name: "Edit", exact: true });
    if (await edit.isVisible().catch(() => false)) await edit.click();
    await row.getByRole("button", { name: "A", exact: true }).click();
    const ask = page.getByRole("dialog", { name: "Absent for full day or half day" });
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: /Half day leave/ }).click();
    await expect(row.getByRole("button", { name: "HA", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Save Attendance/ }).click();
    await confirmIfAsked(page);
    await expect.poll(() => db().prepare("SELECT status FROM staff_attendance WHERE staff_id = ? AND date = ?").get(s.id, date) as any, { timeout: 15_000 })
      .toMatchObject({ status: "Half Day Absent" });
  });

  test("E2E-SAL-4 Expenditure → Expense Reminder: add, then Mark as Paid shows the warning", async ({ page }) => {
    const desc = `ZZ_TEST Rent ${Date.now().toString(36)}`;
    await openSuperAdmin(page);
    await side(page, "Finance Management").click();
    await page.getByRole("button", { name: "Expenditure" }).first().click();
    await page.getByRole("button", { name: "Expense Reminder" }).click();
    await page.getByPlaceholder("10,000").fill("10000");
    await page.getByPlaceholder("Enter description...").fill(desc);
    // the reminder time is a 12-hour box (hour, minute, AM / PM): 11:30 PM
    await page.getByLabel("Reminder time hour").selectOption("11");
    await page.getByLabel("Reminder time minute").selectOption("30");
    await page.getByLabel("Reminder time AM or PM").selectOption("PM");
    await page.getByRole("button", { name: "Submit" }).click();
    await dialog(page).getByRole("button", { name: /^confirm/i }).click();
    const item = page.locator("div").filter({ hasText: desc }).filter({ has: page.getByRole("button", { name: "Mark as Paid" }) }).last();
    await expect(item).toBeVisible({ timeout: 15_000 });
    await item.getByRole("button", { name: "Mark as Paid" }).click();
    await expect(dialog(page)).toContainText("Please make sure you added this in expenditure and mark it as paid.");
    await dialog(page).getByRole("button", { name: "Mark as Paid" }).click();
    await expect(page.locator("div").filter({ hasText: desc }).getByText("Paid", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  });

  test("E2E-SAL-7 an overdue unpaid reminder shows as a banner on every load; Close hides it until reload; Paid removes it", async ({ page }) => {
    const desc = `ZZ_TEST Overdue ${Date.now().toString(36)}`;
    const past = new Date(Date.now() - 3 * 86400000).toISOString().split("T")[0];
    const id = Number(db().prepare(`INSERT INTO expense_reminders (remind_date, amount, description, days_before, remind_time, status, created_at) VALUES (?,?,?,?,?, 'Active', ?)`)
      .run(past, 4200, desc, 1, "00:00", new Date().toISOString()).lastInsertRowid);
    await openSuperAdmin(page, { keepReminders: true });
    const banner = page.getByRole("alert").filter({ hasText: desc });
    await expect(banner).toBeVisible({ timeout: 15_000 });                 // shown at once on login, no new alert needed
    await expect(banner).toContainText("overdue by 3 days");
    await banner.getByRole("button", { name: "Close" }).click();
    await expect(banner).toHaveCount(0);
    await page.waitForTimeout(1500);
    await expect(banner).toHaveCount(0);                                   // still closed while the page stays open
    await page.reload();
    await expect(page.getByRole("alert").filter({ hasText: desc })).toBeVisible({ timeout: 30_000 });   // a reload shows it again
    expect((await patch(`/api/super-admin/expense-reminders/${id}`, { markPaid: true })).status).toBe(200);
    await page.reload();
    await page.waitForTimeout(2500);
    await expect(page.getByRole("alert").filter({ hasText: desc })).toHaveCount(0);   // Paid: gone for good
  });

  test("E2E-SAL-5 a teacher sees today's status and the totals in My Attendance", async ({ page }) => {
    const t = await makeTeacher({ classes: ["2"] });
    await post("/api/super-admin/teacher-attendance", { date: schoolDate(), markedBy: "t", entries: [{ teacherId: t.id, status: "Present" }] });
    await signIn(page, teacherSession(t));
    await page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t);
    await page.goto("/teacher");
    await expect(page.getByText(`Welcome, ${t.name}`)).toBeVisible({ timeout: 30_000 });
    await side(page, "My Attendance").click();
    await expect(page.getByTestId("my-attendance-today")).toContainText("Present", { timeout: 15_000 });
    await expect(page.getByText("Overall")).toBeVisible();
  });

  test("E2E-SAL-6 Edit amount in the Make a Payment popup: the edited amount is paid and shown in Payable", async ({ page }) => {
    const t = await makeTeacher({ salary: 30000 });
    await openSuperAdmin(page);
    await side(page, /^Salary$/).click();
    await page.getByPlaceholder("Name or role…").fill(t.name);
    const row = page.locator("tbody tr").filter({ hasText: t.name });
    await expect(row).toHaveCount(1, { timeout: 15_000 });
    await row.getByRole("button", { name: "Make a Payment" }).click();
    await expect(dialog(page).getByLabel("Salary amount")).toHaveCount(0);        // the amount is not editable until "Edit amount" is chosen
    await dialog(page).getByRole("button", { name: "Edit amount" }).click();
    await dialog(page).getByLabel("Salary amount").fill("27500");
    await expect(dialog(page).getByRole("button", { name: "Pay ₹27,500" })).toBeVisible();
    await dialog(page).getByRole("button", { name: "Pay ₹27,500" }).click();
    await expect(row).toContainText("Paid", { timeout: 15_000 });
    await expect(row).toContainText("₹27,500");
    await expect(row).toContainText("edited from ₹30,000");
    await expect(row.getByRole("button", { name: /^Paid/ })).toBeDisabled();
  });
});
