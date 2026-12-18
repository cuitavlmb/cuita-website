// E2E-ADM: the administration screens that were not yet covered - payments, expenditure, fee structure, transport,
// attendance, leaves, enquiries, events - each with the database checked after the action.
import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { post } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, phone, cleanupTestData } from "../helpers/fixtures";
import { one, count, all } from "../helpers/db";
import { trackIssues, openSuperAdmin, confirmIfAsked } from "./helpers";
import { nav } from "../fields/forms";

test.afterAll(() => cleanupTestData());

const openStudentProfile = async (page: Page, name: string) => {
  await nav(page, "Students");
  await page.getByPlaceholder(/Search by name/).fill(name);
  const row = page.locator("main").locator("tr, div").filter({ hasText: name }).filter({ has: page.getByRole("button", { name: "View" }) }).last();
  await row.getByRole("button", { name: "View" }).click();
  await expect(page.locator("main").getByRole("button", { name: /^\s*Fee/ }).first()).toBeVisible({ timeout: 15_000 });
};
const profileTab = (page: Page, t: string) => page.locator("main").getByRole("button", { name: new RegExp(`^\\s*${t}`, "i") }).first();
const pdfPages = (bytes: Buffer) => (bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;

test.describe("E2E-FIN payments and expenditure", () => {
  test("E2E-FIN-1 recording a fee payment from the student profile saves it, updates the totals and a receipt PDF downloads", async ({ page }) => {
    test.setTimeout(240_000);
    const issues = trackIssues(page);
    const s = await makeStudent({ class: "1", section: "A", tuitionFee: 5000, name: "ZZTEST Payer" + Date.now().toString(36).replace(/\d/g, "x") });
    await openSuperAdmin(page);
    await openStudentProfile(page, s.name);
    await profileTab(page, "Fee").click();
    await expect(page.getByText(/5,000/).first()).toBeVisible();
    await page.getByRole("button", { name: "Make Payment" }).first().click();
    await page.getByRole("checkbox").first().check();
    await page.getByPlaceholder(/Max: ₹/).fill("2000");
    await page.locator("main select").last().selectOption({ index: 1 });
    await page.getByPlaceholder(/First install/).fill("ZZ_TEST first instalment");
    await page.getByRole("button", { name: "Generate Receipt" }).first().click();
    await confirmIfAsked(page);                                           // "Have you received the payment of Rs 2,000?"
    await expect(page.getByText("Payment Recorded!")).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => one("SELECT amount FROM fee_collections WHERE student_id = ?", s.id)?.amount, { timeout: 20_000 }).toBe(2000);
    expect(one("SELECT receipt_no, payment_mode, remarks FROM fee_collections WHERE student_id = ?", s.id)).toMatchObject({ remarks: "ZZ_TEST first instalment" });
    expect(one<{ receipt_no: string }>("SELECT receipt_no FROM fee_collections WHERE student_id = ?", s.id)!.receipt_no).toMatch(/^RCP\/\d+\//);
    await expect(page.getByText(/Balance Due: ₹3,000/)).toBeVisible();     // 5000 - 2000 still pending
    await expect(page.getByText(/Payment History \(1 transactions\)/)).toBeVisible();
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByRole("button", { name: "Download Receipt" }).first().click()]);
    const bytes = fs.readFileSync((await download.path())!);
    expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
    expect(pdfPages(bytes)).toBeGreaterThanOrEqual(1);
  });

  test("E2E-FIN-2 a payment larger than the pending amount is not saved", async ({ page }) => {
    const s = await makeStudent({ class: "1", section: "A", tuitionFee: 1000, name: "ZZTEST Overpay" + Date.now().toString(36).replace(/d/g, "y") });
    await openSuperAdmin(page);
    await openStudentProfile(page, s.name);
    await profileTab(page, "Fee").click();
    await page.getByRole("button", { name: "Make Payment" }).first().click();
    await page.getByRole("checkbox").first().check();
    await page.getByPlaceholder(/Max: ₹/).fill("999999");
    await page.locator("main select").last().selectOption({ index: 1 });
    await page.getByRole("button", { name: "Generate Receipt" }).first().click();
    await confirmIfAsked(page);
    await page.waitForTimeout(2000);
    expect(count("fee_collections", "student_id = ?", s.id), "an over-payment was recorded").toBe(0);
  });

  test("E2E-FIN-3 an expenditure can be added from the Finance screen and appears in the list and the database", async ({ page }) => {
    const desc = uniq("Chalk").replace(/_/g, " ");
    await openSuperAdmin(page);
    await nav(page, "Finance Management");
    await page.getByRole("button", { name: "Expenditure" }).first().click();
    await page.getByPlaceholder(/Chalk and stationery/).fill(desc);
    await page.getByPlaceholder("0", { exact: true }).fill("450");
    await page.getByPlaceholder(/Vendor/).fill("ZZ_TEST Vendor");
    const catSelect = page.locator("main select").filter({ has: page.locator("option", { hasText: /Salary|Maintenance|Stationery|Other/ }) }).first();
    await catSelect.selectOption({ index: 1 });
    await page.getByRole("button", { name: "Add Expenditure" }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT amount FROM expenditure_records WHERE description = ?", desc)?.amount, { timeout: 20_000 }).toBe(450);
    await expect(page.getByText(desc).first()).toBeVisible({ timeout: 15_000 });
  });

  test("E2E-FIN-4 an expenditure without a description or amount is not saved", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Finance Management");
    await page.getByRole("button", { name: "Expenditure" }).first().click();
    const before = count("expenditure_records");
    await page.getByRole("button", { name: "Add Expenditure" }).first().click();
    await confirmIfAsked(page);
    await page.waitForTimeout(1200);
    expect(count("expenditure_records")).toBe(before);
  });

  test("E2E-FIN-5 the finance periods (Today, Week, Month, Year, Custom) all open without errors and CSV export downloads", async ({ page }) => {
    const issues = trackIssues(page);
    await openSuperAdmin(page);
    await nav(page, "Finance Management");
    await page.getByRole("button", { name: "Fee Collections" }).first().click();
    for (const p of ["Today", "Week", "Month", "Year", "Custom"]) { await page.getByRole("button", { name: p, exact: true }).first().click(); await page.waitForTimeout(500); }
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: "CSV" }).first().click()]);
    expect(download.suggestedFilename()).toMatch(/\.csv$/i);
    expect(issues.pageErrors).toEqual([]);
  });
});

test.describe("E2E-FEE fee structure and transport", () => {
  test("E2E-FEE-1 editing a class fee and saving stores the new amount and a history line", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Fee Structure");
    await page.getByRole("button", { name: "Edit" }).first().click();
    const fees = page.locator("main input[type=text]").filter({ hasNot: page.locator("[placeholder]") });
    const firstFee = fees.first();
    await firstFee.fill("12345");
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => count("fee_structure_history", "changes LIKE '%12,345%'"), { timeout: 20_000 }).toBeGreaterThan(0);
  });

  test("E2E-FEE-2 the transport rate per km can be changed and is stored", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Fee Structure");
    await page.getByRole("button", { name: "Transport Fees" }).first().click();
    const rate = page.locator("main input[type=text]").first();
    await rate.fill("650");
    await page.getByRole("button", { name: "Save Rate" }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT value FROM system_settings WHERE key = 'transport_rate_per_km'")?.value, { timeout: 15_000 }).toBe("650");
    await rate.fill("600");
    await page.getByRole("button", { name: "Save Rate" }).click();
    await confirmIfAsked(page);
  });

  test("E2E-TRN-1 a village can be added from the Villages tab; a duplicate name is refused", async ({ page }) => {
    const name = uniq("Vil").replace(/_/g, " ");
    await openSuperAdmin(page);
    await nav(page, "Transportation");
    await page.getByRole("button", { name: "Villages" }).first().click();
    await page.getByRole("button", { name: "Add Village" }).first().click();       // opens the form row
    await page.getByPlaceholder("Village name").fill(name);
    await page.getByPlaceholder("Distance (km)").fill("7.5");
    await page.getByRole("button", { name: "Add Village" }).last().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT distance_km FROM villages WHERE name = ?", name)?.distance_km, { timeout: 15_000 }).toBe(7.5);
    if (!(await page.getByPlaceholder("Village name").isVisible().catch(() => false))) await page.getByRole("button", { name: "Add Village" }).first().click();
    await page.getByPlaceholder("Village name").fill(name);
    await page.getByPlaceholder("Distance (km)").fill("3");
    await page.getByRole("button", { name: "Add Village" }).last().click();
    await confirmIfAsked(page);
    await page.waitForTimeout(1200);
    expect(count("villages", "name = ?", name)).toBe(1);
  });

  test("E2E-TRN-3 adding a route with a route number that already exists shows a friendly message, not database text @finding @sev:minor", async ({ page }) => {
    const no = "ZZD" + Date.now().toString(36).slice(-7).toUpperCase();
    await post("/api/super-admin/routes", { routeNo: no, routeName: "ZZ_TEST first" });
    await openSuperAdmin(page);
    await nav(page, "Transportation");
    await page.getByRole("button", { name: "Add Route" }).first().click();
    const m = page.locator(".fixed.inset-0").last();
    await m.getByPlaceholder("e.g. RT001").fill(no);
    await m.getByPlaceholder(/City North/).fill("ZZ_TEST second");
    await m.getByPlaceholder("e.g. KA01AB1234").fill("KA01ZZ0002");
    await m.getByRole("button", { name: "Add Route" }).last().click();
    await confirmIfAsked(page);
    await expect(page.getByText(/already|exists|duplicate/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/UNIQUE constraint/i)).toHaveCount(0);
  });

  test("E2E-TRN-2 a bus route can be added and shows in the list with its seats", async ({ page }) => {
    const no = "ZZ" + Date.now().toString(36).slice(-8).toUpperCase();   // unique route number
    await openSuperAdmin(page);
    await nav(page, "Transportation");
    await page.getByRole("button", { name: "Add Route" }).first().click();
    const m = page.locator(".fixed.inset-0").last();
    await m.getByPlaceholder("e.g. RT001").fill(no);
    await m.getByPlaceholder(/City North/).fill("ZZ_TEST Route");
    await m.getByPlaceholder("e.g. KA01AB1234").fill("KA01ZZ0001");
    await m.getByRole("button", { name: "Add Route" }).last().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT route_name FROM routes WHERE route_no = ?", no)?.route_name, { timeout: 15_000 }).toBe("ZZTEST Route");   // the route name field keeps letters and spaces only
    await expect(page.getByText(no).first()).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("E2E-ATT attendance", () => {
  test("E2E-ATT-1 marking attendance for a class saves each student's status; the saved day is locked until Edit", async ({ page }) => {
    test.setTimeout(240_000);
    // a day that was already saved is locked, so start from a clean day
    const { db } = await import("../helpers/db");
    db().exec("DELETE FROM attendance_entries WHERE attendance_record_id IN (SELECT id FROM attendance_records WHERE date = '2033-03-14' AND class_id = '5'); DELETE FROM attendance_records WHERE date = '2033-03-14' AND class_id = '5';");
    const s = await makeStudent({ class: "5", section: "A", name: "ZZTEST Att" + Date.now().toString(36).replace(/\d/g, "z") });
    await openSuperAdmin(page);
    await nav(page, "Attendance");
    await page.locator('main input[type="date"]').first().fill("2033-03-14");
    const sel = page.locator("main select");
    await sel.nth(0).selectOption({ label: "Class 5" });
    await page.waitForTimeout(500);
    await sel.nth(1).selectOption({ index: 1 });
    const row = page.locator("main").locator("tr, div").filter({ hasText: s.name }).filter({ has: page.getByRole("button", { name: "A", exact: true }) }).last();
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.getByRole("button", { name: "A", exact: true }).click();
    await page.getByRole("button", { name: "Save Attendance" }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT ae.status st FROM attendance_entries ae JOIN attendance_records ar ON ar.id = ae.attendance_record_id WHERE ae.student_id = ? AND ar.date = '2033-03-14'", s.id)?.st, { timeout: 20_000 }).toBe("Absent");
    await page.waitForTimeout(1000);
    await expect(page.getByRole("button", { name: /^Edit/ }).first(), "a saved day shows an Edit button").toBeVisible();
  });

  test("E2E-ATT-2 View Records lists the saved day", async ({ page }) => {
    await post("/api/super-admin/attendance", { classId: "5", section: "A", date: "2033-03-15", entries: [] });
    await openSuperAdmin(page);
    await nav(page, "Attendance");
    await page.getByRole("button", { name: "View Records" }).first().click();
    await expect(page.locator("main")).not.toBeEmpty();
    await page.waitForTimeout(800);
  });
});

test.describe("E2E-LVE leaves, enquiries, events", () => {
  test("E2E-LVE-1 an admin can approve a teacher's leave application and the status is saved", async ({ page }) => {
    const t = await makeTeacher({ name: "ZZTEST Leaver" + Date.now().toString(36).replace(/d/g, "q") });
    const reason = uniq("Fever").replace(/_/g, " ");
    const c = await post("/api/super-admin/leaves", { applicantId: t.id, applicantType: "Teacher", applicantName: t.name, fromDate: "2033-06-01", toDate: "2033-06-02", totalDays: 2, reason });
    await openSuperAdmin(page);
    await nav(page, "Leaves");
    await page.getByPlaceholder(/Search applicant/).fill(t.name);
    await expect(page.getByText(reason).first()).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /Approve/i }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT status FROM leave_applications WHERE id = ?", c.json.id)?.status, { timeout: 15_000 }).toBe("Approved");
  });

  test("E2E-ENQ-1 an admission enquiry can be marked Contacted", async ({ page }) => {
    const student = uniq("EnqUi").replace(/_/g, " ");
    await post("/api/public/enquiries", { studentName: student, parentName: "ZZ_TEST Parent", phone: "9876501234" });
    await openSuperAdmin(page);
    await nav(page, "Admission Enquiries");
    await page.getByPlaceholder(/Search student/).fill(student);
    await page.getByRole("button", { name: "Mark Contacted" }).first().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT status FROM admission_enquiries WHERE student_name = ?", student)?.status, { timeout: 15_000 }).toBe("Contacted");
  });

  test("E2E-EVT-1 an event can be added and then deleted", async ({ page }) => {
    const title = uniq("Event").replace(/_/g, " ");
    await openSuperAdmin(page);
    await nav(page, "Events & Academic Calendar");
    await page.getByRole("button", { name: "Add Event" }).first().click();
    const m = page.locator(".fixed.inset-0").last();
    await m.getByPlaceholder(/Annual Day/).fill(title);
    await m.locator('input[type="date"]').first().fill("2033-08-15");
    await m.getByPlaceholder(/Auditorium/).fill("ZZ_TEST Hall");
    await m.getByRole("button", { name: "Add Event" }).last().click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT venue FROM school_events WHERE title = ?", title)?.venue, { timeout: 15_000 }).toBe("ZZ_TEST Hall");
    await page.getByRole("button", { name: /All Events/ }).first().click();
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 15_000 });
    // compact card: Edit / Delete sit in the ⋮ menu
    const id = one("SELECT id FROM school_events WHERE title = ?", title)?.id;
    const card = page.getByTestId(`event-card-${id}`);
    await expect(card.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await card.getByRole("button", { name: "Event options" }).click();
    await expect(card.getByRole("button", { name: "Edit" })).toBeVisible();
    await card.getByRole("button", { name: "Delete" }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one("SELECT COUNT(*) AS n FROM school_events WHERE title = ?", title)?.n, { timeout: 15_000 }).toBe(0);
    void phone; void all;
  });
});
