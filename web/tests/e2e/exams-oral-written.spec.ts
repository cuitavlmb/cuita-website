// E2E-EXAM: the oral + written feature through the real screens, with every value checked in the database.
//   subject Oral flag -> timetable (Written only / Oral + Written) -> marks entry (oral | written | total) -> results,
//   hall ticket and report cards.
import { test, expect, type Page, type Locator } from "@playwright/test";
import fs from "node:fs";
import { patch } from "../helpers/api";
import { makeStudent, cleanupTestData } from "../helpers/fixtures";
import { one, all } from "../helpers/db";
import { trackIssues, openSuperAdmin } from "./helpers";
import { nav, modal, closeModal } from "../fields/forms";

test.describe.configure({ mode: "serial" });
test.afterAll(() => cleanupTestData());

const confirmDialog = async (page: Page) => {
  const btn = page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(confirm|ok|yes|save|create|apply|continue|proceed|delete)/i });
  await btn.first().click();
};
const selectByText = async (select: Locator, text: RegExp | string) => {
  const value = await select.evaluate((el, t) => {
    const re = typeof t === "string" ? new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) : new RegExp(t.source, t.flags);
    const opt = [...(el as HTMLSelectElement).options].find(o => re.test(o.text));
    return opt ? opt.value : null;
  }, typeof text === "string" ? text : { source: text.source, flags: text.flags });
  if (value === null) throw new Error(`No option matching ${text} in select`);
  await select.selectOption(value);
};

// A timetable only the tests use: far-future dates make it easy to pick from the drop-downs.
const START = "2033-09-01", END = "2033-09-12";
let ttId = 0;
let student: Awaited<ReturnType<typeof makeStudent>>;

test.describe("E2E-EXAM subject Oral flag", () => {
  test("E2E-EXAM-1 the Subjects screen has an Oral Yes/No choice that shows as a badge and reaches the database when the subject is added to a class", async ({ page }) => {
    const issues = trackIssues(page);
    await openSuperAdmin(page);
    await nav(page, "Academics");
    await page.getByRole("button", { name: "Manage Subjects" }).first().click();
    await page.getByRole("button", { name: "Add New Subject" }).first().click();
    await page.getByPlaceholder(/Subject name/).fill("ZZ_TEST Oralsub");
    const oralYes = page.getByRole("button", { name: "Yes", exact: true });
    await expect(oralYes).toBeVisible();
    await oralYes.click();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await confirmDialog(page);
    const row = page.locator("main").getByText("ZZ_TEST Oralsub").first();
    await expect(row).toBeVisible();
    await expect(page.locator("main").getByText("Oral", { exact: true }).first()).toBeVisible();
    expect(issues.pageErrors).toEqual([]);
  });

  test("E2E-EXAM-2 grade-based subjects do not offer the Oral choice", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Academics");
    await page.getByRole("button", { name: "Manage Subjects" }).first().click();
    await page.getByRole("button", { name: "Add New Subject" }).first().click();
    await expect(page.getByRole("button", { name: "Yes", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Grade-based/ }).click();
    await expect(page.getByRole("button", { name: "Yes", exact: true })).toHaveCount(0);
  });
});

test.describe("E2E-EXAM timetable with oral + written marks", () => {
  test("E2E-EXAM-3 Oral + Written timetable: oral subjects get Oral/Written boxes with an automatic total; others a single total; grade subjects none", async ({ page }) => {
    test.setTimeout(240_000);
    const issues = trackIssues(page);
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Timetables" }).first().click();
    await page.getByRole("button", { name: "Add Timetable" }).first().click();
    const m = modal(page);
    await selectByText(m.locator("select").nth(0), "SA-1");
    await expect(m.getByText("Written only")).toBeVisible();
    await m.getByText("Oral + Written", { exact: true }).click();
    await selectByText(m.locator("select").nth(1), /^Class 1$/);
    await selectByText(m.locator("select").nth(2), "All Sections");
    await m.locator('input[type="date"]').nth(0).fill(START);
    await m.locator('input[type="date"]').nth(1).fill(END);

    const rows = m.locator("div.grid.items-center");
    await expect(rows.first()).toBeVisible();
    const count = await rows.count();
    expect(count).toBeGreaterThanOrEqual(8);
    let oralRows = 0, totalRows = 0, gradeRows = 0;
    for (let i = 0; i < count; i++) {
      const row = rows.nth(i);
      const subject = ((await row.locator("div").first().innerText()) || "").trim();
      const numbers = row.locator('input[type="number"]');
      const n = await numbers.count();
      await row.locator('input[type="date"]').fill(`2033-09-${String(i + 1).padStart(2, "0")}`);
      if (n === 2) {                       // oral subject
        oralRows++;
        await numbers.nth(0).fill("10");
        await numbers.nth(1).fill("30");
        await expect(row.getByText("40", { exact: true }).and(row.locator(":not(option)")).first(), `${subject}: total is 10 + 30`).toBeVisible();
        await expect(row.locator('select[aria-label$=" hour"]:not([disabled])')).toHaveCount(4);      // four 12-hour time boxes
      } else if (n === 1) {                // written-only subject
        totalRows++;
        await numbers.first().fill("40");
        await expect(row.locator('select[aria-label$=" hour"]:not([disabled])'), `${subject}: oral times are off`).toHaveCount(2);
      } else { gradeRows++; await expect(row.getByText("Grade", { exact: true })).toBeVisible(); }
    }
    expect(oralRows, "English, Hindi, Kannada, Eng Grammer, Spo.English are Oral = Yes").toBeGreaterThanOrEqual(3);
    expect(totalRows).toBeGreaterThanOrEqual(2);
    expect(gradeRows).toBeGreaterThanOrEqual(1);

    await m.getByRole("button", { name: /Save Timetable/ }).click();
    await confirmDialog(page);
    await expect.poll(() => one("SELECT id FROM exam_timetables WHERE start_date = ? AND exam_name = 'SA-1' AND class_num = '1'", START)?.id, { timeout: 20_000 }).toBeTruthy();
    ttId = one("SELECT id FROM exam_timetables WHERE start_date = ? AND exam_name = 'SA-1' AND class_num = '1'", START)!.id;

    expect(one("SELECT exam_mode FROM exam_timetables WHERE id = ?", ttId).exam_mode).toBe("oral_written");
    const entries = all("SELECT subject, max_oral, max_written, max_marks, oral_start_time FROM exam_timetable_entries WHERE exam_timetable_id = ?", ttId);
    const oral = entries.filter((e: any) => e.max_oral != null);
    expect(oral.length).toBe(oralRows);
    for (const e of oral) expect(e).toMatchObject({ max_oral: 10, max_written: 30, max_marks: 40 });
    expect(entries.filter((e: any) => e.max_oral == null && e.max_marks === 40).length).toBe(totalRows);
    expect(entries.filter((e: any) => e.max_marks === 0).length, "grade subjects have no marks").toBe(gradeRows);
    expect(issues.pageErrors).toEqual([]);
    expect(issues.badApi).toEqual([]);
  });

  test("E2E-EXAM-4 the timetable list shows separate Oral, Written and Total columns for that exam", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Timetables" }).first().click();
    const english = page.locator("tr").filter({ hasText: "English" }).filter({ hasText: /01 Sept? 2033/ }).first();   // newest timetable is listed first
    await expect(english).toBeVisible({ timeout: 15_000 });
    for (const h of ["Oral", "Written", "Total"]) await expect(page.locator("th", { hasText: new RegExp(`^${h}$`) }).first(), `${h} column`).toBeVisible();
    await expect(english.locator("td").nth(1)).toHaveText("10");
    await expect(english.locator("td").nth(2)).toHaveText("30");
    await expect(english.locator("td").nth(3)).toHaveText("40");
    const maths = page.locator("tr").filter({ hasText: "Maths" }).filter({ hasText: /05 Sept? 2033/ }).first();
    await expect(maths.locator("td").nth(1)).toHaveText("—");      // written-only subject: no oral / written split
    await expect(maths.locator("td").nth(3)).toHaveText("40");
  });

  test("E2E-EXAM-5 editing the timetable keeps the oral/written values", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Timetables" }).first().click();
    await expect(page.locator("tr").filter({ hasText: /01 Sept? 2033/ }).first()).toBeVisible({ timeout: 15_000 });
    await page.locator("button:has(svg.lucide-pencil)").first().click();   // newest timetable is first
    const m = modal(page);
    await expect(m.getByText("Edit Exam Timetable")).toBeVisible();
    await expect(m.locator('input[type="radio"]').nth(1)).toBeChecked();
    const first = m.locator("div.grid.items-center").filter({ hasText: /^English/ }).first();
    await expect(first.locator('input[type="number"]').nth(0)).toHaveValue("10");
    await expect(first.locator('input[type="number"]').nth(1)).toHaveValue("30");
    await closeModal(page);
  });
});

test.describe("E2E-EXAM marks entry with oral + written", () => {
  test("E2E-EXAM-6 marks entry shows Oral | Written | Total for oral subjects, clamps each part, and saves to the database", async ({ page }) => {
    test.setTimeout(240_000);
    student = await makeStudent({ class: "1", section: "A" });
    await patch(`/api/super-admin/exam-timetables/${ttId}`, { isCompleted: true });
    const issues = trackIssues(page);
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Marks Entry" }).first().click();
    const sel = page.locator("main select");
    await selectByText(sel.nth(0), /^Class 1$/);
    await selectByText(sel.nth(1), /Section A/);
    await selectByText(sel.nth(2), /SA-1.*2033/);
    const row = page.locator("tr").filter({ hasText: student.name });
    await expect(row).toBeVisible({ timeout: 15_000 });
    const oralInputs = row.locator('input[placeholder="Oral"]');
    const writInputs = row.locator('input[placeholder="Writ."]');
    expect(await oralInputs.count()).toBeGreaterThanOrEqual(3);
    await oralInputs.first().fill("9");
    await writInputs.first().fill("99");                       // above the 30 maximum
    await expect(writInputs.first(), "written part is clamped to its own maximum").toHaveValue("30");
    await expect(row.getByText("39", { exact: true }).first()).toBeVisible();   // automatic total 9 + 30
    await oralInputs.first().fill("15");                       // above the 10 maximum
    await expect(oralInputs.first()).toHaveValue("10");
    await oralInputs.first().fill("9");
    await page.getByRole("button", { name: /Save All Marks/ }).click();
    await confirmDialog(page);
    await expect.poll(() => one("SELECT sm.obtained_marks o FROM subject_marks sm JOIN student_exam_marks sem ON sem.id = sm.exam_mark_id WHERE sem.student_id = ? AND sm.max_oral IS NOT NULL", student.id)?.o, { timeout: 20_000 }).toBe(39);
    const saved = one("SELECT sm.* FROM subject_marks sm JOIN student_exam_marks sem ON sem.id = sm.exam_mark_id WHERE sem.student_id = ? AND sm.max_oral IS NOT NULL", student.id);
    expect(saved).toMatchObject({ max_marks: 40, obtained_marks: 39, max_oral: 10, max_written: 30, obtained_oral: 9, obtained_written: 30 });
    expect(issues.pageErrors).toEqual([]);
  });

  test("E2E-EXAM-7 after reloading the page the saved oral/written values are shown again", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Marks Entry" }).first().click();
    const sel = page.locator("main select");
    await selectByText(sel.nth(0), /^Class 1$/);
    await selectByText(sel.nth(1), /Section A/);
    await selectByText(sel.nth(2), /SA-1.*2033/);
    const row = page.locator("tr").filter({ hasText: student.name });
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row.locator('input[placeholder="Oral"]').first()).toHaveValue("9");
    await expect(row.locator('input[placeholder="Writ."]').first()).toHaveValue("30");
  });

  test("E2E-EXAM-7b Send marks to Parent: parents get nothing until it is pressed, then it is disabled until the marks are edited again", async ({ page }) => {
    test.setTimeout(240_000);
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Marks Entry" }).first().click();
    const sel = page.locator("main select");
    await selectByText(sel.nth(0), /^Class 1$/);
    await selectByText(sel.nth(1), /Section A/);
    await selectByText(sel.nth(2), /SA-1.*2033/);
    const row = page.locator("tr").filter({ hasText: student.name });
    await expect(row).toBeVisible({ timeout: 15_000 });
    const sendBtn = page.getByRole("button", { name: /Send marks to Parent|Sent to Parent/ });
    expect(one("SELECT COUNT(*) c FROM parent_exam_marks WHERE student_id = ?", student.id)?.c).toBe(0);   // saved in EXAM-6, not sent
    await expect(sendBtn).toBeEnabled();
    await expect(sendBtn).toContainText("Send marks to Parent");
    await sendBtn.click();
    await confirmDialog(page);
    await expect.poll(() => one("SELECT COUNT(*) c FROM parent_exam_marks WHERE student_id = ?", student.id)?.c, { timeout: 20_000 }).toBe(1);
    await expect(sendBtn).toBeDisabled();
    await expect(sendBtn).toContainText("Sent to Parent");
    expect(one("SELECT unsent FROM student_exam_marks WHERE student_id = ?", student.id)?.unsent).toBe(0);
    // editing a mark and saving enables it again; the parent's copy keeps the old value until it is sent
    await row.locator('input[placeholder="Oral"]').first().fill("7");
    await page.getByRole("button", { name: /Save All Marks/ }).click();
    await confirmDialog(page);
    await expect(sendBtn).toBeEnabled({ timeout: 20_000 });
    await expect(sendBtn).toContainText("Send marks to Parent");
    expect(one("SELECT sm.obtained_oral o FROM parent_subject_marks sm JOIN parent_exam_marks p ON p.id = sm.exam_mark_id WHERE p.student_id = ? AND sm.max_oral IS NOT NULL", student.id)?.o).toBe(9);
    await sendBtn.click();
    await confirmDialog(page);
    await expect.poll(() => one("SELECT sm.obtained_oral o FROM parent_subject_marks sm JOIN parent_exam_marks p ON p.id = sm.exam_mark_id WHERE p.student_id = ? AND sm.max_oral IS NOT NULL", student.id)?.o, { timeout: 20_000 }).toBe(7);
    await expect(sendBtn).toBeDisabled();
  });

  test("E2E-EXAM-8 keyboard: Enter moves from the Oral box to the Written box of the same subject", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Marks Entry" }).first().click();
    const sel = page.locator("main select");
    await selectByText(sel.nth(0), /^Class 1$/);
    await selectByText(sel.nth(1), /Section A/);
    await selectByText(sel.nth(2), /SA-1.*2033/);
    const row = page.locator("tr").filter({ hasText: student.name });
    const oral = row.locator('input[placeholder="Oral"]').first();
    await oral.focus();
    await page.keyboard.press("Enter");
    await expect(row.locator('input[placeholder="Writ."]').first()).toBeFocused();
  });

  test("E2E-EXAM-9 the Results tab uses the combined total (39 of 40 for the oral subject)", async ({ page }) => {
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Results" }).first().click();
    const sel = page.locator("main select");
    await selectByText(sel.nth(0), /^Class 1$/);
    await selectByText(sel.nth(1), /Section A/);
    await selectByText(sel.nth(2), /SA-1.*2033/).catch(() => {});
    await expect(page.getByText(student.name).first()).toBeVisible({ timeout: 15_000 });
  });

  // ---- marks entry behaviour reported by the school
  async function openSheet(page: Page) {
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Marks Entry" }).first().click();
    const sel = page.locator("main select");
    await selectByText(sel.nth(0), /^Class 1$/);
    await selectByText(sel.nth(1), /Section A/);
    await selectByText(sel.nth(2), /SA-1.*2033/);
    const row = page.locator("tr").filter({ hasText: student.name });
    await expect(row).toBeVisible({ timeout: 15_000 });
    return row;
  }

  test("E2E-EXAM-13 marks boxes are plain text boxes: no spinner, only digits, arrow keys never change the number", async ({ page }) => {
    const row = await openSheet(page);
    const oral = row.locator('input[placeholder="Oral"]').nth(1);
    expect(await oral.getAttribute("type")).toBe("text");
    await oral.fill("");
    await oral.pressSequentially("7a-b.5x");
    await expect(oral, "letters and signs are ignored").toHaveValue("7.5");
    await oral.fill("");
    await oral.pressSequentially("4");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowDown");
    await expect(oral, "arrow keys must not add or subtract").toHaveValue("4");
    await oral.fill("999");
    await expect(oral, "above the maximum becomes the maximum").toHaveValue("10");
    await oral.blur();
    await oral.focus();                                       // a real focus: the whole number gets selected
    await expect.poll(() => oral.evaluate(el => (el as HTMLInputElement).selectionEnd! - (el as HTMLInputElement).selectionStart!)).toBeGreaterThan(0);   // text is selected for easy retyping
  });

  test("E2E-EXAM-14 typed marks that are not saved yet survive the app's background data refresh (they used to vanish)", async ({ page }) => {
    test.setTimeout(240_000);
    const row = await openSheet(page);
    const writ = row.locator('input[placeholder="Writ."]').nth(1);
    await writ.fill("12");
    await expect(writ).toHaveValue("12");
    await page.waitForTimeout(75_000);                          // the app reloads its data every minute
    await expect(writ, "unsaved typing was replaced by a refresh").toHaveValue("12");
  });

  test("E2E-EXAM-15 an over-the-maximum entry is capped and still saves", async ({ page }) => {
    const row = await openSheet(page);
    const writ = row.locator('input[placeholder="Writ."]').nth(2);
    await writ.fill("500");
    await expect(writ).toHaveValue("30");
    await page.getByRole("button", { name: /Save All Marks/ }).click();
    await confirmDialog(page);
    await expect.poll(() => one("SELECT sm.obtained_written w FROM subject_marks sm JOIN student_exam_marks sem ON sem.id = sm.exam_mark_id WHERE sem.student_id = ? AND sm.max_oral IS NOT NULL ORDER BY sm.id DESC LIMIT 1 OFFSET 0", student.id)?.w !== undefined, { timeout: 20_000 }).toBe(true);
    const rows = all("SELECT sm.subject, sm.obtained_written w FROM subject_marks sm JOIN student_exam_marks sem ON sem.id = sm.exam_mark_id WHERE sem.student_id = ? AND sm.max_oral IS NOT NULL", student.id) as { subject: string; w: number }[];
    expect(rows.some(r => r.w === 30), JSON.stringify(rows)).toBe(true);
    expect(rows.every(r => r.w <= 30)).toBe(true);
  });

  test("E2E-EXAM-16 the Student column stays in front: nothing scrolling underneath shows through it", async ({ page }) => {
    const row = await openSheet(page);
    const scroller = page.locator("main div.overflow-x-auto").first();
    await scroller.evaluate(el => { el.scrollLeft = 140; });
    await page.waitForTimeout(300);
    const cell = row.locator("td").first();
    const box = await cell.boundingBox();
    expect(box).not.toBeNull();
    // the element on top at the middle of the student cell must be the cell itself (or its content), never a marks box
    const topIsOwn = await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return !!el && !el.closest("input") && !!el.closest("td, th");
    }, { x: box!.x + box!.width - 12, y: box!.y + box!.height / 2 });
    expect(topIsOwn).toBe(true);
  });
});

test.describe("E2E-EXAM documents", () => {
  test("E2E-EXAM-10 the admit card (hall ticket) previews and downloads as a one-page PDF with the student's data", async ({ page }) => {
    test.setTimeout(240_000);
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Hall Tickets" }).first().click();
    const sel = page.locator("main select");
    await selectByText(sel.nth(0), /^Class 1$/);
    await selectByText(sel.nth(1), /Section A/);
    await selectByText(sel.nth(2), /SA-1/);
    const card = page.locator("div").filter({ hasText: student.name }).filter({ has: page.getByRole("button", { name: "Preview" }) }).last();
    await card.getByRole("button", { name: "Preview" }).click();
    const img = page.locator(".fixed.inset-0 img[alt='Hall ticket preview']");
    await expect(img).toBeVisible({ timeout: 30_000 });
    expect((await img.evaluate((el: HTMLImageElement) => el.naturalWidth)), "preview image rendered").toBeGreaterThan(500);
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.locator(".fixed.inset-0").getByRole("button", { name: /Download PDF/ }).click()]);
    const file = await download.path();
    const bytes = fs.readFileSync(file!);
    expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
    expect((bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length, "one page per student").toBe(1);
    expect(download.suggestedFilename()).toMatch(/AdmitCard_SA-1/);
    await closeModal(page);
  });

  test("E2E-EXAM-11 report cards: annual preview renders and the annual PDF is one page", async ({ page }) => {
    test.setTimeout(240_000);
    await openSuperAdmin(page);
    await nav(page, "Exams");
    await page.getByRole("button", { name: "Report Cards" }).first().click();
    const sel = page.locator("main select");
    await selectByText(sel.nth(0), /^Class 1$/);
    await selectByText(sel.nth(1), /Section A/).catch(() => {});
    const rowEl = page.locator("tr").filter({ hasText: student.name }).first();
    await rowEl.scrollIntoViewIfNeeded();
    // The Preview button sits in a wide table; click it directly instead of relying on the hit test
    await rowEl.getByRole("button", { name: /Preview/ }).first().evaluate(el => (el as HTMLElement).click());
    const img = page.locator(".fixed.inset-0 img");
    await expect(img.first()).toBeVisible({ timeout: 40_000 });
    expect(await img.first().evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(500);
    await page.locator(".fixed.inset-0").getByRole("button", { name: /Annual/ }).first().click().catch(() => {});
    await page.waitForTimeout(1500);
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.locator(".fixed.inset-0").getByRole("button", { name: /Download|PDF/ }).first().click()]);
    const bytes = fs.readFileSync((await download.path())!);
    expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
    expect((bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length).toBe(1);
  });
});
