import { describe, it, expect } from "vitest";
import { buildServiceLetterText, joinList, longDate, letterSchoolName, renderTeacherServiceLetterCanvas } from "../../src/lib/teacherServiceLetterPdf";
import { sanitizeLetterExtras, parseLetterExtra, defaultLetterExtras, MAX_LETTER_JSON } from "../../src/lib/teacherLetterExtras";
import { serverEnv } from "../../src/lib/pdfEnvServer";
import { cleanPen, cleanOtherDetails } from "../../src/lib/studentExtraFields";

const teacher = { name: "Savitha Rao", school: "CUITA School", subjects: ["Mathematics", "Science", "English"], classes: ["Class 1", "Class 2", "Class 3"], joiningDate: "2021-06-03" };
const base = defaultLetterExtras(teacher, "", new Date(2026, 10, 11));
const school = "CUITA School";

describe("UNIT-LTR teacher service letter", () => {
  it("UNIT-LTR-1 several subjects and classes are joined 'A, B and C'; one is plain; blanks and repeats are dropped", () => {
    expect(joinList(["A"])).toBe("A");
    expect(joinList(["A", "B"])).toBe("A and B");
    expect(joinList(["A", "B", "C"])).toBe("A, B and C");
    expect(joinList(["A", " ", "A", "B"])).toBe("A and B");
    expect(joinList([])).toBe("");
    const p = buildServiceLetterText(teacher, base, school)[0];
    expect(p).toContain("a Mathematics, Science and English teacher");
    expect(p).toContain("Class 1, Class 2 and Class 3");
    expect(p).not.toContain("classes Class");                                 // the names already say "Class"
  });

  it("UNIT-LTR-2 the period: from the joining date to the end date, or 'till date' while the teacher still works", () => {
    expect(longDate("2021-06-03")).toBe("3 June 2021");
    expect(buildServiceLetterText(teacher, base, school)[0]).toContain("from 3 June 2021 till date");
    expect(buildServiceLetterText(teacher, { ...base, endDate: "2026-04-10" }, school)[0]).toContain("from 3 June 2021 to 10 April 2026");
    expect(buildServiceLetterText({ ...teacher, joiningDate: "" }, { ...base, startDate: "2020-01-05" }, school)[0]).toContain("from 5 January 2020");
  });

  it("UNIT-LTR-3 a single subject, 'an' before a vowel, a designation, no subjects, and classes can be left out", () => {
    expect(buildServiceLetterText({ ...teacher, subjects: ["English"], classes: [] }, base, school)[0]).toContain("as an English teacher at");
    expect(buildServiceLetterText({ ...teacher, subjects: ["Maths"], classes: [] }, base, school)[0]).toContain("as a Maths teacher at");
    expect(buildServiceLetterText(teacher, { ...base, designation: "Senior Teacher" }, school)[0]).toContain("as a Senior Teacher, teaching Mathematics, Science and English at");
    expect(buildServiceLetterText({ ...teacher, subjects: [], classes: [] }, base, school)[0]).toContain("as a teacher at");
    expect(buildServiceLetterText(teacher, { ...base, includeClasses: false }, school)[0]).not.toContain("Class 1");
    expect(buildServiceLetterText({ ...teacher, classes: ["Nursery", "LKG"] }, base, school)[0]).toContain("taught classes Nursery and LKG");
  });

  it("UNIT-LTR-4 the pronoun follows the choice with the right verb: they have / he has / she has", () => {
    const they = buildServiceLetterText(teacher, base, school).join(" ");
    expect(they).toContain("They possess a deep knowledge of their subject matter");
    expect(they).toContain("they have consistently");
    const he = buildServiceLetterText(teacher, { ...base, pronoun: "he" }, school).join(" ");
    expect(he).toContain("He possesses a deep knowledge of his subject matter");
    expect(he).toContain("he has consistently");
    expect(he).not.toMatch(/\b(her|their|they|she)\b/i);
    const she = buildServiceLetterText(teacher, { ...base, pronoun: "she" }, school).join(" ");
    expect(she).toContain("She possesses");
    expect(she).toContain("her future endeavors");
    expect(she).not.toMatch(/\b(his|their|they|he)\b/i);
  });

  it("UNIT-LTR-5 the template wording is all there and the school name reads well", () => {
    const text = buildServiceLetterText(teacher, base, school);
    expect(text).toHaveLength(4);
    expect(text[0]).toContain("This is to certify that Savitha Rao has worked as");
    expect(text[1]).toContain("exceptional educator");
    expect(text[2]).toContain("active participant in the school community");
    expect(text[3]).toContain("We are grateful for Savitha Rao's contributions");
    expect(letterSchoolName("CUITA SCHOOL")).toBe("CUITA School");
    expect(letterSchoolName("Little Flower School")).toBe("Little Flower School");
    expect(letterSchoolName("")).toBe("our school");
  });

  it("UNIT-LTR-6 the extras are sanitised and parsed safely", () => {
    const x = sanitizeLetterExtras({ startDate: "2020-01-05", endDate: "not a date", designation: "  Head   of Dept ", pronoun: "robot", includeClasses: false, signatoryName: "x".repeat(500), evil: "<script>" });
    expect(x).toMatchObject({ startDate: "2020-01-05", endDate: "", designation: "Head of Dept", pronoun: "they", includeClasses: false });
    expect(x.signatoryName.length).toBe(80);
    expect(JSON.stringify(x)).not.toContain("script");
    expect(parseLetterExtra(null)).toBeNull();
    expect(parseLetterExtra(JSON.stringify({ pronoun: "she" }))?.pronoun).toBe("she");
    expect(() => parseLetterExtra("{nope")).toThrow(/not valid/);
    expect(() => parseLetterExtra("[1]")).toThrow(/not valid/);
    expect(() => parseLetterExtra("x".repeat(MAX_LETTER_JSON + 1))).toThrow(/too long/);
    expect(base).toMatchObject({ startDate: "2021-06-03", endDate: "", pronoun: "they", signatoryTitle: "Headmaster/Secretary", issueDate: "2026-11-11" });
  });

  it("UNIT-LTR-7 the letter draws on the server canvas (letterhead, body and signature) without errors", async () => {
    const canvas = await renderTeacherServiceLetterCanvas(teacher, { ...base, signatoryName: "Mrs. Kavitha" }, serverEnv) as unknown as { width: number; height: number };
    expect(canvas.width).toBe(210 * 8);
    expect(canvas.height).toBe(297 * 8);
  });

  it("UNIT-STU PEN number and Other details are cleaned", () => {
    expect(cleanPen("1234-5678-901234")).toBe("12345678901");        // digits only, at most 11
    expect(cleanPen("abc")).toBeNull();
    expect(cleanPen(null)).toBeNull();
    expect(cleanPen("  0042 ")).toBe("0042");
    expect(cleanOtherDetails("  line one\r\nline two  ")).toBe("line one\nline two");
    expect(cleanOtherDetails("x".repeat(900))!.length).toBe(500);
    expect(cleanOtherDetails("   ")).toBeNull();
  });
});
