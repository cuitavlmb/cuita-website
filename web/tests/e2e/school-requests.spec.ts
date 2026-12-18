// E2E-REQ: the school's change requests - delete a student's photo (profile and Add/Edit form), Caste Category accepts
// spaces, no TC / Aadhaar upload on the Documents tab, and a footer without the "Contact Us" column.
import { test, expect, type Page } from "@playwright/test";
import { makeStudent, uiName, cleanupTestData } from "../helpers/fixtures";
import { upload, get } from "../helpers/api";
import { trackIssues, openSuperAdmin, confirmIfAsked } from "./helpers";
import { nav, modal } from "../fields/forms";

test.afterAll(() => cleanupTestData());

const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));

async function openProfile(page: Page, name: string) {
  await openSuperAdmin(page);
  await nav(page, "Students");
  await page.getByPlaceholder(/Search by name/).fill(name);
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "View" }).first().click();
  await page.waitForTimeout(1500);
}
const tab = (page: Page, label: string) => page.locator("main").getByRole("button", { name: new RegExp(`^\\s*${label}`, "i") }).first();

test.describe("E2E-REQ change requests from the school", () => {
  test("E2E-REQ-1 the student profile can remove the photo", async ({ page }) => {
    const name = uiName("ReqPh");
    const s = await makeStudent({ name, class: "1", section: "A" });
    expect((await upload(`/api/people/photo/${s.studentId}`, "p.png", PNG, "image/png")).status).toBe(200);
    expect((await get(`/api/people/photo/${s.studentId}`)).status).toBe(200);
    const issues = trackIssues(page);
    await openProfile(page, name);
    await page.getByRole("button", { name: "Remove photo" }).click();
    await confirmIfAsked(page);
    await expect.poll(async () => (await get(`/api/people/photo/${s.studentId}`)).status, { timeout: 20_000 }).toBe(404);
    expect(issues.pageErrors).toEqual([]);
  });

  test("E2E-REQ-2 the Add Student form can remove a picked photo before saving", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Students");
    await page.getByRole("button", { name: "Add Student" }).first().click();
    const m = modal(page);
    await expect(m.getByRole("button", { name: /^Remove$/ })).toHaveCount(0);          // nothing to remove yet
    await m.locator('input[type="file"]').setInputFiles({ name: "p.png", mimeType: "image/png", buffer: Buffer.from(PNG) });
    await expect(m.getByRole("button", { name: /^Remove$/ })).toBeVisible();
    await m.getByRole("button", { name: /^Remove$/ }).click();
    await expect(m.getByRole("button", { name: /^Remove$/ })).toHaveCount(0);
    await expect(m.getByRole("button", { name: /^Upload$/ })).toBeVisible();
  });

  test("E2E-REQ-3 Caste Category in the student edit form accepts spaces", async ({ page }) => {
    const name = uiName("ReqCaste");
    await makeStudent({ name, class: "1", section: "A" });
    await openProfile(page, name);
    await page.getByRole("button", { name: /^Edit/ }).first().click();
    const caste = page.locator('xpath=//*[normalize-space(text())="Caste Category"]/following::input[1]').first();
    await caste.fill("Other Backward Class");
    await expect(caste).toHaveValue("Other Backward Class");
  });

  test("E2E-REQ-4 the Documents tab has no Transfer Certificate or Aadhaar Card upload", async ({ page }) => {
    const name = uiName("ReqDoc");
    await makeStudent({ name, class: "1", section: "A" });
    await openProfile(page, name);
    await tab(page, "Documents").click();
    await page.waitForTimeout(800);
    const main = page.locator("main");
    await expect(main.getByText("Transfer Certificate (TC)")).toHaveCount(0);
    await expect(main.getByText("Aadhaar Card")).toHaveCount(0);
    await expect(main.locator('input[type="file"]')).toHaveCount(0);
    await expect(main.getByText(/Accepted upload formats/)).toHaveCount(0);
  });

  test("E2E-REQ-5 the footer has no Contact Us column and shows the full school name", async ({ page }) => {
    await page.goto("/");
    const footer = page.locator("footer");
    await footer.scrollIntoViewIfNeeded();
    await expect(footer.getByText("Contact Us")).toHaveCount(0);
    await expect(footer).toContainText("CUITA");
    const nameEl = footer.locator("p.font-black").first();
    await expect(nameEl).toBeVisible();
    const clipped = await nameEl.evaluate(el => el.scrollWidth > el.clientWidth + 1);
    expect(clipped, "the school name is cut off").toBe(false);
  });
});
