// E2E-FOCUS: a text box must keep the cursor while you type. A component declared inside another component is rebuilt on
// every key press, which threw the cursor out of the box after one letter (teacher Messages reply, sidebar search).
import { test, expect, type Page } from "@playwright/test";
import { post } from "../helpers/api";
import { makeStudent, makeTeacher, uiName, cleanupTestData } from "../helpers/fixtures";
import { one } from "../helpers/db";
import { openSuperAdmin, signIn, confirmIfAsked } from "./helpers";
import { teacherSession } from "../helpers/session";

test.afterAll(() => cleanupTestData());

async function openTeacherMessages(page: Page, t: { id: number; name: string; teacherId: string }) {
  await signIn(page, teacherSession(t));
  await page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t);
  await page.goto("/teacher");
  await page.locator("aside button, nav button").filter({ hasText: "Messages" }).first().click();
}

test.describe("E2E-FOCUS the cursor stays in the box while typing", () => {
  test("E2E-FOCUS-1 teacher Messages: a whole reply can be typed without clicking into the box again, and it is saved", async ({ page }) => {
    const t = await makeTeacher({ classes: ["3"], classTeacherFor: [{ classId: "3", section: "A" }] });
    const kid = await makeStudent({ class: "3", section: "A", name: uiName("MsgKid") });
    const subject = "Lunch box question";
    const sent = await post("/api/parent/messages", { studentId: kid.id, subject, message: "ZZ_TEST my child forgot the lunch box" });
    expect(sent.status).toBe(200);

    await openTeacherMessages(page, t);
    const card = page.locator("div.rounded-2xl").filter({ hasText: subject }).first();
    const box = card.getByPlaceholder("Type a reply…");
    await expect(box).toBeVisible({ timeout: 20_000 });
    await box.click();
    const sentence = "Please send it tomorrow";
    for (let i = 1; i <= sentence.length; i++) {
      await page.keyboard.type(sentence[i - 1]);
      await expect(box, `the cursor left the box after ${i} letter(s)`).toBeFocused();
    }
    await expect(box).toHaveValue(sentence);
    await card.getByRole("button", { name: "Reply" }).click();
    await confirmIfAsked(page);
    await expect.poll(() => one<{ teacher_reply: string; status: string }>("SELECT teacher_reply, status FROM parent_messages WHERE id = ?", sent.json.id), { timeout: 20_000 })
      .toMatchObject({ teacher_reply: sentence, status: "responded" });
  });

  test("E2E-FOCUS-2 super admin sidebar: typing in 'Search module...' keeps the cursor and narrows the menu", async ({ page }) => {
    await openSuperAdmin(page);
    const box = page.getByPlaceholder("Search module...").locator("visible=true").first();
    await box.click();
    for (const [i, ch] of [..."fee"].entries()) {
      await page.keyboard.type(ch);
      await expect(box, `the cursor left the search box after ${i + 1} letter(s)`).toBeFocused();
    }
    await expect(box).toHaveValue("fee");
    await expect(page.locator("aside button").filter({ hasText: "Fee Structure" }).first()).toBeVisible();
    await expect(page.locator("aside button").filter({ hasText: "Transportation" })).toHaveCount(0);
  });
});
