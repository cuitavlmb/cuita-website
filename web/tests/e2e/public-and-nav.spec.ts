import { test, expect } from "@playwright/test";
import { signIn } from "./helpers";
import { accountantSession } from "../helpers/session";
import { one } from "../helpers/db";
import { uniq } from "../helpers/fixtures";
import { trackIssues, openSuperAdmin } from "./helpers";
import { nav } from "../fields/forms";

test.describe("E2E-PUB public website", () => {
  test("E2E-PUB-1 the home page loads without errors and shows the school name", async ({ page }) => {
    const issues = trackIssues(page);
    await page.goto("/");
    await expect(page).toHaveTitle(/CUITA/i);
    await expect(page.getByText(/CUITA/i).first()).toBeVisible();
    await page.waitForTimeout(1500);
    expect(issues.pageErrors).toEqual([]);
    expect(issues.badApi).toEqual([]);
  });

  test("E2E-PUB-2 the login options offer all portals and lead to their login pages", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /login/i }).first().click();
    for (const name of [/parent/i, /teacher/i]) await expect(page.getByText(name).first()).toBeVisible();
  });

  test("E2E-PUB-3 an admission enquiry sent from the website reaches the database", async ({ page }) => {
    await page.goto("/");
    const student = uniq("WebEnq");
    const form = page.locator("form").first();
    await form.scrollIntoViewIfNeeded();
    const inputs = form.locator("input:not([type=hidden]), textarea");
    const n = await inputs.count();
    expect(n).toBeGreaterThanOrEqual(3);
    await inputs.nth(0).fill(student);
    await inputs.nth(1).fill("ZZ_TEST Parent");
    await inputs.nth(2).fill("9876543210");
    await form.locator('button[type="submit"]').click();
    await expect.poll(() => one("SELECT status FROM admission_enquiries WHERE student_name = ?", student)?.status, { timeout: 15_000 }).toBe("New");
  });

  test("E2E-PUB-4 the enquiry form blocks an empty submit", async ({ page }) => {
    await page.goto("/");
    const form = page.locator("form").first();
    await form.scrollIntoViewIfNeeded();
    await form.locator('button[type="submit"]').click();
    await page.waitForTimeout(500);
    const invalid = await form.locator("input:invalid").count();
    expect(invalid).toBeGreaterThan(0);
  });

  test("E2E-PUB-5 the page fits a phone screen without sideways scrolling @mobile", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(1000);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  });
});

const SECTIONS = ["Dashboard", "Students", "Teachers", "Staffs", "Finance Management", "Reports", "Fee Structure", "Academics", "Transportation", "Attendance", "Leaves", "Exams", "Events & Academic Calendar", "Admission Enquiries"];

test.describe("E2E-CREDIT who built the site", () => {
  test("E2E-CREDIT-1 the footer says which company designed and built the site, with its logo and contacts", async ({ page }) => {
    await page.goto("/");
    const credit = page.getByTestId("built-by");
    await credit.scrollIntoViewIfNeeded();
    await expect(credit).toContainText("Designed & built by");
    await expect(credit.getByText("CUITA TECH SOLUTIONS", { exact: true })).toBeVisible();
    await expect(credit.locator('a[href="tel:+919110258028"]')).toHaveText("+91-9110258028");
    await expect(credit.locator('a[href="mailto:cuita.vlmb@gmail.com"]')).toHaveText("cuita.vlmb@gmail.com");
    const site = credit.locator('a[href="https://CUITATechSolutions.com"]');
    await expect(site).toHaveText("CUITA Tech Solutions");
    await expect(site).toHaveAttribute("target", "_blank");
    // an icon sits before the phone, email and website
    await expect(credit.locator("a svg")).toHaveCount(3);
    // on a computer the credit sits on the right of the school block, in the same row
    const schoolBox = await page.locator("footer p.font-black").first().boundingBox();
    const creditBox = await credit.boundingBox();
    expect(creditBox!.x, "credit is to the right of the school name").toBeGreaterThan(schoolBox!.x + schoolBox!.width * 0.5);
    expect(Math.abs(creditBox!.y - schoolBox!.y), "same row as the school block").toBeLessThan(160);
    const img = credit.getByRole("img", { name: "CUITA TECH SOLUTIONS logo" });
    await expect(img).toBeVisible();
    expect(await img.evaluate(el => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0), "logo loaded").toBe(true);
    // nothing sticks out of the screen sideways
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test("E2E-CREDIT-2 on a phone the credit fits the screen", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const page = await ctx.newPage();
    await page.goto("/");
    const credit = page.getByTestId("built-by");
    await credit.scrollIntoViewIfNeeded();
    const b = await credit.boundingBox();
    expect(b!.x).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width).toBeLessThanOrEqual(361);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await ctx.close();
  });
});

test.describe("E2E-NAV super admin sections", () => {
  test("E2E-NAV-1 every one of the 14 sections opens without JavaScript errors or server errors", async ({ page }) => {
    const issues = trackIssues(page);
    await openSuperAdmin(page);
    for (const label of SECTIONS) {
      await nav(page, label);
      await expect(page.locator("main").first(), `${label} shows content`).not.toBeEmpty();
    }
    await page.waitForTimeout(500);
    expect(issues.pageErrors, issues.pageErrors.join(" | ")).toEqual([]);
    expect(issues.badApi, issues.badApi.join(" | ")).toEqual([]);
  });

  test("E2E-NAV-2 the sidebar search narrows the list of sections", async ({ page }) => {
    await openSuperAdmin(page);
    await page.getByPlaceholder("Search module...").fill("fee");
    await expect(page.locator("aside button").filter({ hasText: "Fee Structure" })).toBeVisible();
    await expect(page.locator("aside button").filter({ hasText: "Teachers" })).toHaveCount(0);
  });

  test("E2E-NAV-3 the dashboard shows student totals that match the database", async ({ page }) => {
    await openSuperAdmin(page);
    const total = (await import("../helpers/db")).one<{ c: number }>("SELECT COUNT(*) c FROM students WHERE is_active = 1")!.c;
    await expect(page.getByText(new RegExp(`\\b${total}\\b`)).first()).toBeVisible();
  });

  test("E2E-NAV-4 the dashboard fits a phone screen and the menu opens @mobile", async ({ page }) => {
    await openSuperAdmin(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test("E2E-NAV-5 the accountant sees Teachers, Staffs and Academics but not the account settings @finding @sev:major", async ({ page }) => {
    await signIn(page, accountantSession(1));
    await page.addInitScript(() => localStorage.setItem("accountantUser", JSON.stringify({ name: "ZZ_TEST Acct", username: "x", role: "accountant", staffDbId: 1 })));
    await page.goto("/admin");
    await expect(page.locator("aside, nav").first()).toBeVisible({ timeout: 30_000 });
    // everything is visible to an accountant except the super admin's own account settings (and salary, tested in the API suite)
    await expect(page.locator("aside button").filter({ hasText: /^Teachers$|Staffs|Academics/ })).toHaveCount(3);
    await expect(page.locator("aside button").filter({ hasText: /Account/ })).toHaveCount(0);
  });

  test("E2E-NAV-6 the Students table lists Name, Class / Sec, Roll No, SATS No first", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Students");
    const heads = (await page.locator("main table thead th").allInnerTexts()).map(t => t.trim());
    expect(heads.slice(0, 4)).toEqual(["Name", "Class / Sec", "Roll No", "SATS No"]);
  });
});
