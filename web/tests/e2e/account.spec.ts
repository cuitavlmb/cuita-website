// E2E-ACC: the super admin's Change Username / Password screen.
import { test, expect, type Page } from "@playwright/test";
import { db } from "../helpers/db";
import { cleanupTestData } from "../helpers/fixtures";
import { trackIssues, openSuperAdmin, signIn } from "./helpers";
import { nav } from "../fields/forms";
import { accountantSession } from "../helpers/session";

test.describe.configure({ mode: "serial" });

function restore() {
  // the server creates these two tables the first time it needs them, so on a fresh test database they may not exist yet
  for (const sql of ["DELETE FROM superadmin_account", "DELETE FROM auth_revocations WHERE role = 'superadmin'"]) {
    try { db().prepare(sql).run(); } catch { /* table not created yet: nothing to clean */ }
  }
}
test.beforeAll(restore);
test.afterAll(() => { restore(); cleanupTestData(); });

const MENU = "Change Username/Password";
async function openAccount(page: Page) {
  await openSuperAdmin(page);
  await nav(page, MENU);
  await expect(page.getByRole("heading", { name: /Change Username/ })).toBeVisible();
}
const confirmDialog = async (page: Page) => {
  await page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(confirm|ok|yes|save|change|apply|continue|proceed)/i }).first().click();
};

test.describe("E2E-ACC change username / password", () => {
  test("E2E-ACC-1 the menu is there for the super admin and missing for an accountant", async ({ page, browser }) => {
    await openSuperAdmin(page);
    await expect(page.locator("aside button, nav button").filter({ hasText: MENU }).first()).toBeVisible();

    const ctx = await browser.newContext();
    const acct = await ctx.newPage();
    await signIn(acct, accountantSession(1));
    await acct.addInitScript(() => localStorage.setItem("accountantUser", JSON.stringify({ name: "ZZ_TEST Acct", username: "x", role: "accountant", staffDbId: 1 })));
    await acct.goto("/admin");
    await expect(acct.locator("aside, nav").first()).toBeVisible({ timeout: 30_000 });
    await expect(acct.locator("aside button, nav button").filter({ hasText: MENU })).toHaveCount(0);
    await ctx.close();
  });

  test("E2E-ACC-2 both forms have exactly the requested fields and show clear messages for wrong input", async ({ page }) => {
    const issues = trackIssues(page);
    await openAccount(page);
    // Change Username: New Username + Current Password + Submit
    await page.waitForTimeout(1500);       // the boxes start empty (a browser may try to fill saved logins; that is wiped)
    await expect(page.getByLabel("Enter New Username")).toHaveValue("");
    await expect(page.getByLabel("Enter Current Password")).toHaveValue("");
    await expect(page.getByLabel("Enter New Username")).toHaveAttribute("autocomplete", "off");
    await expect(page.getByLabel("Enter Current Password")).toHaveAttribute("autocomplete", "new-password");
    await expect(page.getByLabel("Enter New Username")).toBeVisible();
    await expect(page.getByLabel("Enter Current Password")).toBeVisible();
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(page.locator('[role="status"]').first()).toContainText("Enter the new username");
    await page.getByLabel("Enter New Username").fill("x".repeat(30));
    await expect(page.getByLabel("Enter New Username"), "at most 20 characters can be typed").toHaveValue("x".repeat(20));
    await page.getByLabel("Enter Current Password").fill("admin@2026");
    await page.getByLabel("Enter New Username").fill("SuperAdmin");          // same as the login name "superadmin", only the case differs
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(page.locator('[role="status"]').first()).toContainText("different");
    // wrong current password is reported by the server
    await page.getByLabel("Enter New Username").fill("Other_Name");
    await page.getByLabel("Enter Current Password").fill("not-the-password");
    await page.getByRole("button", { name: "Submit" }).click();
    await confirmDialog(page);
    await expect(page.locator('[role="status"]').first()).toContainText("Current password is incorrect");

    // Change Password: Current Password + New Password + Submit
    await page.getByRole("button", { name: "Change Password" }).first().click();
    await expect(page.getByLabel("Enter Current Password")).toBeVisible();
    await expect(page.getByLabel("Enter New Password")).toBeVisible();
    await page.getByLabel("Enter Current Password").fill("admin@2026");
    await page.getByLabel("Enter New Password").fill("short");
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(page.locator('[role="status"]').first()).toContainText("at least 8");
    await page.getByLabel("Enter New Password").fill("admin@2026");
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(page.locator('[role="status"]').first()).toContainText("different");
    expect(issues.pageErrors).toEqual([]);
  });

  test("E2E-ACC-3 a new username replaces \"Super Admin\" in the top bar, the sidebar and the dashboard, and works for the next login", async ({ page }) => {
    await openAccount(page);
    await expect(page.locator("aside")).toContainText("Super Admin");
    await page.getByLabel("Enter New Username").fill("Ui_Principal");
    await page.getByLabel("Enter Current Password").fill("admin@2026");
    await page.getByRole("button", { name: "Submit" }).click();
    await confirmDialog(page);
    await expect(page.locator('[role="status"]').first()).toContainText("Ui_Principal", { timeout: 20_000 });
    await expect(page.locator("aside")).toContainText("Ui_Principal");
    await expect(page.locator("aside")).not.toContainText("Super Admin");
    await nav(page, "Dashboard");
    await expect(page.locator("main")).toContainText("Ui_Principal");
    // the login page accepts the new name only
    const ctx = await page.context().browser()!.newContext();
    const p2 = await ctx.newPage();
    await p2.goto("/super-admin-login");
    await p2.getByPlaceholder("Enter username").fill("superadmin");
    await p2.getByPlaceholder("Enter password").fill("admin@2026");
    await p2.locator('button[type="submit"]').click();
    await expect(p2.getByText(/invalid username or password/i)).toBeVisible({ timeout: 15_000 });
    await p2.getByPlaceholder("Enter username").fill("Ui_Principal");
    await p2.locator('button[type="submit"]').click();
    await p2.waitForURL("**/super-admin", { timeout: 30_000 });
    await ctx.close();
  });
});
