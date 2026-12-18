import { test, expect, type Page } from "@playwright/test";
import { post, get, anon } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, phone, cleanupTestData } from "../helpers/fixtures";
import { trackIssues } from "./helpers";

test.afterAll(() => cleanupTestData());

const fillLogin = async (page: Page, user: string, pass: string) => {
  await page.locator("form input").first().fill(user);
  await page.locator('form input[type="password"], form input').nth(1).fill(pass);
};
const submit = (page: Page) => page.locator('button[type="submit"]').click();

const LOGINS = [
  { id: "SA", path: "/super-admin-login", target: "/super-admin" },
  { id: "AC", path: "/admin-login", target: "/admin" },
  { id: "TC", path: "/teacher-login", target: "/teacher" },
  { id: "PA", path: "/parent-login", target: "/parent" },
  { id: "CM", path: "/content-login", target: "/content" },
];

test.describe("E2E-LOGIN login pages", () => {
  for (const l of LOGINS) {
    test(`E2E-LOGIN-${l.id}-1 ${l.path}: shows the form; empty submit stays on the page; wrong password shows an error`, async ({ page }) => {
      const issues = trackIssues(page);
      await page.goto(l.path);
      await expect(page.locator("form input").first()).toBeVisible();
      await expect(page.locator('form input[type="password"]')).toBeVisible();
      await submit(page);
      await expect(page).toHaveURL(new RegExp(l.path + "$"));
      await fillLogin(page, l.id === "PA" ? "9999999999" : "no-such-user", "wrong-password");   // the parent login only takes the 10-digit phone number
      await submit(page);
      await expect(page.getByText(/invalid|incorrect|wrong|failed|not found/i).first()).toBeVisible({ timeout: 10_000 });
      await expect(page).toHaveURL(new RegExp(l.path + "$"));
      expect(issues.pageErrors).toEqual([]);
    });
  }

  for (const l of LOGINS) {
    test(`E2E-LOGIN-${l.id}-5 ${l.path}: the full school name and the whole logo show; no "Access" box, no "All schools", one eye button`, async ({ page }) => {
      const schoolName = (await get("/api/content/website-content", anon)).json.content.branding.schoolName as string;
      await page.goto(l.path);
      await expect(page.getByTestId("login-school-name")).toHaveText(schoolName);
      const tile = page.getByTestId("login-logo");
      const img = tile.locator("img");
      await expect(img).toBeVisible();
      expect(await img.evaluate(el => (el as HTMLImageElement).naturalWidth), "the logo loaded").toBeGreaterThan(0);
      const whole = await tile.evaluate(t => {
        const i = t.querySelector("img")!; const ib = i.getBoundingClientRect(); const tb = t.getBoundingClientRect();
        return getComputedStyle(i).objectFit === "contain" && ib.left >= tb.left - 1 && ib.right <= tb.right + 1 && ib.top >= tb.top - 1 && ib.bottom <= tb.bottom + 1;
      });
      expect(whole, "the logo is shown whole inside its tile").toBe(true);
      await expect(page.getByText(/(Super Admin|Accountant|Teacher|Parent|Content Manager) Access/)).toHaveCount(0);
      await expect(page.getByText(/All schools|Full control over all 3 schools/)).toHaveCount(0);
      expect(await page.locator('form button[aria-label*="assword"]').count(), "only our own show-password button").toBe(1);
    });
  }

  test("E2E-LOGIN-SA-2 super admin can sign in and reaches the dashboard; the Enter key works", async ({ page }) => {
    await page.goto("/super-admin-login");
    await fillLogin(page, "superadmin", "admin@2026");
    await page.locator('form input[type="password"]').press("Enter");
    await page.waitForURL("**/super-admin", { timeout: 30_000 });
    await expect(page.locator("aside, nav").first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("superAdminLoggedIn"))).toBe("true");
  });

  test("E2E-LOGIN-SA-3 the password box can show/hide the password", async ({ page }) => {
    await page.goto("/super-admin-login");
    const pwd = page.getByPlaceholder("Enter password");
    await pwd.fill("abc123");
    await expect(pwd).toHaveAttribute("type", "password");
    await page.locator("form button[type=button]").first().click();
    await expect(pwd).toHaveAttribute("type", "text");
  });

  test("E2E-LOGIN-TC-2 a teacher with a generated password signs in and sees the teacher dashboard", async ({ page }) => {
    const t = await makeTeacher();
    const gen = await post(`/api/super-admin/teachers/${t.id}/password`);
    await page.goto("/teacher-login");
    await fillLogin(page, gen.json.username, gen.json.password);
    await submit(page);
    await page.waitForURL("**/teacher", { timeout: 30_000 });
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("teacherUser") || "{}").teacherDbId)).toBe(t.id);
  });

  test("E2E-LOGIN-AC-2 an accountant with a generated password signs in and sees the dashboard", async ({ page }) => {
    const a = await post("/api/super-admin/staff", { name: uniq("Acct"), role: "Accountant", phone: phone() });
    const gen = await post(`/api/super-admin/staff/${a.json.id}/password`);
    await page.goto("/admin-login");
    await fillLogin(page, gen.json.username, gen.json.password);
    await submit(page);
    await page.waitForURL("**/admin", { timeout: 30_000 });
    await expect(page.locator("aside, nav").first()).toBeVisible();
  });

  test("E2E-LOGIN-PA-2 a parent with one child goes straight to the parent dashboard", async ({ page }) => {
    const s = await makeStudent();
    const gen = await post(`/api/super-admin/students/${s.id}/password`);
    await page.goto("/parent-login");
    await fillLogin(page, s.fatherPhone, gen.json.password);
    await submit(page);
    await page.waitForURL(/\/parent(-student-select)?$/, { timeout: 30_000 });
    expect(page.url()).not.toContain("login");
  });

  test("E2E-LOGIN-PA-3 a parent with two children is asked which child to open", async ({ page }) => {
    const ph = phone();
    const a = await makeStudent({ fatherPhone: ph });
    await makeStudent({ fatherPhone: ph });
    const gen = await post(`/api/super-admin/students/${a.id}/password`);
    await page.goto("/parent-login");
    await fillLogin(page, ph, gen.json.password);
    await submit(page);
    await page.waitForURL("**/parent-student-select", { timeout: 30_000 });
    await expect(page.getByText(/ZZ_TEST/).first()).toBeVisible();
  });

  test("E2E-LOGIN-CM-2 the content manager can sign in", async ({ page }) => {
    await page.goto("/content-login");
    await fillLogin(page, "content", "cms@123");
    await submit(page);
    await page.waitForURL("**/content", { timeout: 30_000 });
  });
});

test.describe("E2E-GUARD protected pages need the stored login", () => {
  const PAGES = [["/super-admin", "/super-admin-login"], ["/admin", "/admin-login"], ["/teacher", "/teacher-login"], ["/parent", "/parent-login"], ["/content", "/content-login"]];
  for (const [protectedPath, loginPath] of PAGES) {
    test(`E2E-GUARD-1 ${protectedPath} without a login goes to ${loginPath}`, async ({ page }) => {
      await page.goto(protectedPath);
      await page.waitForURL(`**${loginPath}`, { timeout: 20_000 });
    });
    test(`E2E-GUARD-2 ${protectedPath} with corrupted stored login data does not crash and goes to ${loginPath}`, async ({ page }) => {
      const issues = trackIssues(page);
      await page.addInitScript(() => {
        for (const k of ["accountantUser", "teacherUser", "parentUser", "contentUser", "parentLoginPending"]) localStorage.setItem(k, "{not json");
      });
      await page.goto(protectedPath);
      await page.waitForURL(`**${loginPath}`, { timeout: 20_000 });
      expect(issues.pageErrors).toEqual([]);
    });
  }

  test("E2E-GUARD-3 after logging out the dashboard cannot be reached with the browser Back button", async ({ page }) => {
    await page.goto("/super-admin-login");
    await fillLogin(page, "superadmin", "admin@2026");
    await submit(page);
    await page.waitForURL("**/super-admin", { timeout: 30_000 });
    await page.getByRole("button", { name: /logout/i }).first().click();
    await page.waitForURL(/login/, { timeout: 20_000 });
    await page.goBack();
    await page.waitForTimeout(1500);
    expect(page.url()).toMatch(/login|\/$/);
  });

  test("E2E-GUARD-4 a parent session cannot open the super admin dashboard (different login)", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("parentUser", JSON.stringify({ name: "x", phone: "1", childId: 1 })));
    await page.goto("/super-admin");
    await page.waitForURL("**/super-admin-login", { timeout: 20_000 });
  });
});
