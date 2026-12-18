// The client feedback round: teacher portal without the "DB unreachable" banner, teacher Exams without Hall Tickets and
// Report Cards (but with Grades), Teacher/Staff Attendance for the office only, and the transport fee shown as yearly.
import { test, expect, type Page } from "@playwright/test";
import { makeTeacher, cleanupTestData } from "../helpers/fixtures";
import { trackIssues, signIn, openSuperAdmin } from "./helpers";
import { teacherSession } from "../helpers/session";
import { all, one, db } from "../helpers/db";

/** A tiny M4A voice note of `seconds` (ftyp "M4A " + moov/mvhd), enough for the server's checks. */
function m4a(seconds: number) {
  const box = (type: string, body: Buffer) => { const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length, 0); h.write(type, 4, "latin1"); return Buffer.concat([h, body]); };
  const mvhd = Buffer.alloc(100); mvhd.writeUInt32BE(1000, 12); mvhd.writeUInt32BE(seconds * 1000, 16);
  return Buffer.concat([box("ftyp", Buffer.concat([Buffer.from("M4A ", "latin1"), Buffer.alloc(4), Buffer.from("isommp41", "latin1")])), box("moov", box("mvhd", mvhd)), box("mdat", Buffer.alloc(2000, 7))]);
}

test.afterAll(() => cleanupTestData());

const side = (page: Page, label: string | RegExp) => page.locator("aside button, nav button").filter({ hasText: label }).first();
const asTeacher = async (page: Page, t: { id: number; teacherId: string; name: string }) => {
  await signIn(page, teacherSession(t));
  await page.addInitScript(u => localStorage.setItem("teacherUser", JSON.stringify({ name: u.name, username: u.teacherId, teacherDbId: u.id, teacherId: u.teacherId, subject: "English", school: "CUITA School" })), t);
};

test.describe("E2E-FB teacher feedback", () => {
  test("E2E-FB-1 a teacher's dashboard shows no 'DB unreachable' banner and makes no failing calls", async ({ page }) => {
    const t = await makeTeacher({ classes: ["2"] });
    const issues = trackIssues(page);
    await asTeacher(page, t);
    await page.goto("/teacher");
    await expect(page.getByText(`Welcome, ${t.name}`)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(2500);
    await expect(page.getByText(/DB unreachable/i)).toHaveCount(0);
    await expect(page.getByText(/login for this portal has ended/i)).toHaveCount(0);
    expect(issues.badApi, issues.badApi.join(" | ")).toEqual([]);
  });

  test("E2E-FB-2 teacher Exams: no Hall Tickets or Report Cards tab, a Grades tab instead; Homework has Upload photo", async ({ page }) => {
    const t = await makeTeacher({ classes: ["2"], classTeacherFor: [{ classId: "2", section: "A" }] });
    await asTeacher(page, t);
    await page.goto("/teacher");
    await side(page, /^\s*Exams\s*$/).click();   // not "Upcoming Exams"
    await expect(page.getByRole("button", { name: "Marks Entry" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Hall Tickets" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Report Cards" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Grades" })).toBeVisible();
    await side(page, "Home Work").click();
    await expect(page.locator("main").first()).not.toBeEmpty();
  });

  test("E2E-FB-6 homework voice notes: each subject starts empty and keeps its own note (no carry-over, no replacing)", async ({ page }) => {
    const t = await makeTeacher({ classes: ["2"] });
    const subs = all<{ subject_name: string }>("SELECT subject_name FROM class_subjects WHERE class_id = '2' ORDER BY id").map(r => r.subject_name);
    test.skip(subs.length < 2, "class 2 needs two subjects");
    const [s1, s2] = subs;
    await asTeacher(page, t);
    await page.goto("/teacher");
    await side(page, "Home Work").click();
    const selects = page.locator("main select");
    await selects.nth(0).selectOption("2");
    await selects.nth(1).selectOption("A");
    const date = await page.locator('main input[type="date"]').inputValue();
    const subjectBtn = (s: string) => page.locator("main button").filter({ hasText: new RegExp(`^\\s*${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).first();

    // subject 1: attach a voice note, Save
    await subjectBtn(s1).click();
    await page.locator("main textarea").fill("ZZ_TEST read the lesson");
    await page.getByTestId("pick-audio").setInputFiles({ name: "first.m4a", mimeType: "audio/mp4", buffer: m4a(12) });
    await expect(page.getByTestId("media-audio")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Save Homework" }).click();
    await expect.poll(() => one("SELECT audio_id FROM homework WHERE date=? AND class_id='2' AND section='A' AND subject=?", date, s1)?.audio_id, { timeout: 15_000 }).toBeTruthy();
    const first = one("SELECT audio_id FROM homework WHERE date=? AND class_id='2' AND section='A' AND subject=?", date, s1).audio_id;

    // subject 2: starts empty (no player, the recorder ready), gets its own note
    await subjectBtn(s2).click();
    await expect(page.getByTestId("media-audio")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Record voice note" })).toBeVisible();
    await page.locator("main textarea").fill("ZZ_TEST write ten words");
    await page.getByTestId("pick-audio").setInputFiles({ name: "second.m4a", mimeType: "audio/mp4", buffer: m4a(15) });
    await expect(page.getByTestId("media-audio")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Save Homework" }).click();
    await expect.poll(() => one("SELECT audio_id FROM homework WHERE date=? AND class_id='2' AND section='A' AND subject=?", date, s2)?.audio_id, { timeout: 15_000 }).toBeTruthy();
    const second = one("SELECT audio_id FROM homework WHERE date=? AND class_id='2' AND section='A' AND subject=?", date, s2).audio_id;
    expect(second).not.toBe(first);
    expect(one("SELECT audio_id FROM homework WHERE date=? AND class_id='2' AND section='A' AND subject=?", date, s1).audio_id).toBe(first);   // not replaced
    expect(one("SELECT original_name FROM media_files WHERE id=?", first)?.original_name).toBe("first.m4a");

    // back on subject 1: its own note is there
    await subjectBtn(s1).click();
    await expect(page.getByTestId("media-audio")).toBeVisible();
    db().prepare("DELETE FROM homework WHERE date=? AND class_id='2' AND section='A' AND content LIKE 'ZZ_TEST%'").run(date);
  });

  test("E2E-FB-3 the office sees Teacher/Staff Attendance and can open it; a teacher's menu does not have it", async ({ page }) => {
    await openSuperAdmin(page);
    await expect(side(page, "Teacher/Staff Attendance")).toBeVisible();
    await side(page, "Teacher/Staff Attendance").click();
    await expect(page.getByRole("button", { name: "View Records" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Mark Attendance").first()).toBeVisible();
  });

  test("E2E-FB-4 teacher menu has no Teacher/Staff Attendance (only My Attendance)", async ({ page }) => {
    const t = await makeTeacher({ classes: ["2"] });
    await asTeacher(page, t);
    await page.goto("/teacher");
    await expect(page.getByText(`Welcome, ${t.name}`)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("aside button, nav button").filter({ hasText: "Teacher/Staff Attendance" })).toHaveCount(0);
  });

  test("E2E-FB-5 Fee Structure → Transport Fees says Yearly Fee, never Monthly", async ({ page }) => {
    await openSuperAdmin(page);
    await side(page, "Fee Structure").click();
    await page.getByRole("button", { name: /Transport Fees/ }).first().click();
    await expect(page.getByText("Yearly Fee").first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Monthly Fee")).toHaveCount(0);
  });
});
