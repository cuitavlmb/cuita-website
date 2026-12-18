import { expect, type Page } from "@playwright/test";
import { cookieFor, superAdminSession, type TestSession } from "../helpers/session";
import { BASE } from "../helpers/env";
import fs from "node:fs";
import path from "node:path";

// Collects everything that goes wrong in the browser while a test runs.
export interface Issues { pageErrors: string[]; consoleErrors: string[]; badApi: string[]; dialogs: string[] }

export function trackIssues(page: Page): Issues {
  const issues: Issues = { pageErrors: [], consoleErrors: [], badApi: [], dialogs: [] };
  page.on("pageerror", e => issues.pageErrors.push(String(e.message).split("\n")[0]));
  page.on("console", m => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (/Failed to load resource/.test(t)) return;          // reported through "response" below with the URL
    issues.consoleErrors.push(t.slice(0, 200));
  });
  page.on("response", r => {
    const url = r.url();
    if (!url.includes("/api/")) return;
    if (r.status() >= 500) issues.badApi.push(`${r.status()} ${r.request().method()} ${url.replace(/^https?:\/\/[^/]+/, "")}`);
  });
  page.on("dialog", d => { issues.dialogs.push(`${d.type()}: ${d.message()}`); d.dismiss().catch(() => {}); });
  return issues;
}

// The portals keep "logged in" only in localStorage (there is no server session), so tests that are not about
// logging in set the same flag the login page sets. Login behaviour itself is tested through the real login pages.
export async function asSuperAdmin(page: Page, opts: SignInOptions = {}) {
  await signIn(page, superAdminSession, opts);
  await page.addInitScript(() => { try { localStorage.setItem("superAdminLoggedIn", "true"); } catch { /* ignore */ } });
}

export async function openSuperAdmin(page: Page, opts: SignInOptions = {}) {
  await asSuperAdmin(page, opts);
  const due = page.waitForResponse(r => r.url().includes("/expense-reminders/due"), { timeout: 20_000 }).catch(() => null);
  await page.goto("/super-admin");
  await expect(page.locator("main").first()).toBeVisible({ timeout: 30_000 });   // (the sidebar is a hidden menu on phone screens)
  await page.waitForTimeout(1500);       // initial data load
  await due;                             // the reminder banners come with this answer
  await page.waitForTimeout(300);
  if (!opts.keepReminders) await closeReminderBanners(page);
}

// Overdue expense reminders (the test database is a copy of the real one) show as banners over the header, which would
// block clicks in unrelated tests: close them like a user does. They only come back on the next page load.
export async function closeReminderBanners(page: Page) {
  const close = page.getByRole("alert").getByRole("button", { name: "Close" });
  for (let i = 0; i < 10 && (await close.count()) > 0; i++) await close.first().click();
}

export async function loginSuperAdminThroughUi(page: Page) {
  await page.goto("/super-admin-login");
  await page.getByPlaceholder("Enter username").fill("superadmin");
  await page.getByPlaceholder("Enter password").fill("admin@2026");
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/super-admin", { timeout: 30_000 });
}

// Result files for the report (one JSON per run, shared by all browser tests)
const OUT = () => process.env.TEST_REPORT_DIR || path.resolve(process.cwd(), "tests", ".tmp", "pw");
export function appendJson(file: string, key: string, value: unknown) {
  const dir = OUT();
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, file);
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(fs.readFileSync(p, "utf8")); } catch { /* new file */ }
  data[key] = value;
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
}

// Many actions ask "Are you sure?" first; click through it if it appears (no error if it does not).
export async function confirmIfAsked(page: Page) {
  const btn = page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(confirm|yes|ok|delete|remove|deactivate|apply)/i }).first();   // also "Yes, Generate Receipt"
  try {
    await btn.waitFor({ state: "visible", timeout: 8000 });
    await btn.click();
  } catch (e) {
    if (process.env.TEST_DEBUG) console.log("confirmIfAsked: no click -", String((e as Error).message).split(String.fromCharCode(10))[0]);
  }
}

// The server now keeps the real login in a signed cookie. Tests that are not about logging in start with that cookie,
// plus the same localStorage details the login page saves (the page guards read both).
export interface SignInOptions { keepReminders?: boolean }
export async function signIn(page: Page, session: TestSession, opts: SignInOptions = {}) {
  await page.context().addCookies([await cookieFor(session, BASE)]);
  // The test database is a copy of the real one, whose overdue expense reminders would show as banners over the page header
  // (on a phone: over the menu button) and block clicks in tests that are not about reminders. Those tests see none; the
  // reminder tests pass keepReminders to see the real ones.
  if ((session.role === "superadmin" || session.role === "accountant") && !opts.keepReminders) {
    await page.route("**/api/super-admin/expense-reminders/due", route => route.fulfill({ json: { reminders: [] } }));
  }
}
