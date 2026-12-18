import { describe, it, expect } from "vitest";
import {
  sanitizeExtras, parseExtraParam, defaultExtras, schoolFromSettings, studentKn, relationWord, salutation, relationVerb, dmy,
  MAX_ROWS, MAX_EXTRA_JSON, SCHOOL_DEFAULTS, SCHOOL_SETTING_KEYS,
} from "../../src/lib/certificateExtras";
import { startPage } from "../../src/lib/certificateKit";
import { serverEnv } from "../../src/lib/pdfEnvServer";

describe("UNIT-CERT certificate extras", () => {
  it("UNIT-CERT-1 sanitizeExtras keeps only known keys, trims and caps text and rows, and keeps the Kannada blocks", () => {
    const x = sanitizeExtras({
      classFrom: "  LKG  ", evil: "<script>", place: "p".repeat(500), school: { name: " ಶಾಲೆ ", village: " V ", other: 1 }, kn: { name: " ರವಿ ", extra: "x" },
      rows: Array.from({ length: 9 }, (_, i) => ({ cls: ` c${i} `, from: "2020-01-01", extra: "x" })),
      exams: "not a list",
    });
    expect(x.classFrom).toBe("LKG");
    expect(x.place.length).toBe(60);
    expect(x.school).toEqual({ name: "ಶಾಲೆ", village: "V", taluk: "", district: "", headmaster: "" });
    expect(x.kn).toEqual({ name: "ರವಿ", father: "", village: "", taluk: "", district: "" });
    expect(x.rows).toHaveLength(MAX_ROWS);
    expect(x.rows[0]).toEqual({ cls: "c0", from: "2020-01-01", to: "", ref: "" });
    expect(x.exams).toEqual([]);
    expect(JSON.stringify(x)).not.toContain("script");
  });

  it("UNIT-CERT-2 parseExtraParam: absent is null; bad JSON, non-objects and oversized values are refused", () => {
    expect(parseExtraParam(null)).toBeNull();
    expect(parseExtraParam("")).toBeNull();
    expect(parseExtraParam(JSON.stringify({ place: "ತಾಲೂಕು" }))?.place).toBe("ತಾಲೂಕು");
    expect(() => parseExtraParam("{nope")).toThrow(/not valid/);
    expect(() => parseExtraParam("[1,2]")).toThrow(/not valid/);
    expect(() => parseExtraParam("7")).toThrow(/not valid/);
    expect(() => parseExtraParam("x".repeat(MAX_EXTRA_JSON + 1))).toThrow(/too long/);
  });

  it("UNIT-CERT-3 defaults are Kannada: class and place, the academic year, today, the school from Settings (else the school's own place names)", () => {
    const today = new Date(2026, 10, 10);
    const d = defaultExtras({ class: "3", dateOfAdmission: "2021-06-03T00:00:00", admissionNumber: " 435/2006-07 ", name: "Ravi Shetty" }, "3rd Standard", "2025-26", {}, today);
    expect(d).toMatchObject({ classTo: "3ನೇ ತರಗತಿ", yearPassed: "2025-26", issueDate: "2026-11-10", leavingDate: "" });
    expect(d.school).toEqual(SCHOOL_DEFAULTS);
    expect(d.place).toBe(SCHOOL_DEFAULTS.village);
    expect(d.kn.name).toBe("ರವಿ ಶೆಟ್ಟಿ");
    expect(d.rows[0]).toEqual({ cls: "3ನೇ ತರಗತಿ", from: "2021-06-03", to: "", ref: "435/2006-07" });
    const s = schoolFromSettings({ school_village_kn: "ಹೊಸಹಳ್ಳಿ", school_taluk_kn: "ಹಗರಿಬೊಮ್ಮನಹಳ್ಳಿ", headmaster_name_kn: " ಶ್ರೀಮತಿ ರಾವ್ ", school_name_kn: "ನನ್ನ ಶಾಲೆ" });
    expect(defaultExtras({}, "1", "2025-26", s, today).school).toEqual({ name: "ನನ್ನ ಶಾಲೆ", village: "ಹೊಸಹಳ್ಳಿ", taluk: "ಹಗರಿಬೊಮ್ಮನಹಳ್ಳಿ", district: SCHOOL_DEFAULTS.district, headmaster: "ಶ್ರೀಮತಿ ರಾವ್" });
    expect(Object.values(SCHOOL_SETTING_KEYS).every(k => k.endsWith("_kn"))).toBe(true);
  });

  it("UNIT-CERT-4 the student's Kannada: saved text wins, otherwise the automatic suggestion; nothing stays in English", () => {
    const k = studentKn({ name: "Arjun Shetty", fatherName: "Ravi Shetty", village: "Taluk", taluk: "Taluk", city: "District", nameKn: "ಅರ್ಜುನ ಶೆಟ್ಟಿ" });
    expect(k.name).toBe("ಅರ್ಜುನ ಶೆಟ್ಟಿ");                         // saved
    expect(k.father).toBe("ರವಿ ಶೆಟ್ಟಿ");                           // suggested
    expect(k.district).toBe("ಜಿಲ್ಲೆ");
    for (const v of Object.values(k)) expect(v).not.toMatch(/[A-Za-z]/);
  });

  it("UNIT-CERT-5 the wording follows the gender and never uses husband / wife words", () => {
    expect(relationWord("Male")).toBe("ಮಗ");
    expect(relationWord("female")).toBe("ಮಗಳು");
    expect(salutation("Male")).toBe("ಕುಮಾರ");
    expect(salutation("Female")).toBe("ಕುಮಾರಿ");
    expect(relationVerb("Male")).toBe("ರವರ ಮಗನಾಗಿದ್ದು,");
    expect(relationVerb("Female")).toBe("ರವರ ಮಗಳಾಗಿದ್ದು,");
    for (const g of ["Male", "Female", "", undefined, "Other"]) {
      for (const w of [relationWord(g), salutation(g), relationVerb(g)]) expect(w).not.toMatch(/ಪತಿ|ಪತ್ನಿ|ಹೆಂಡತಿ/);
    }
    expect(dmy("2015-06-09")).toBe("09-06-2015");
    expect(dmy("2015-6-9T00:00:00")).toBe("09-06-2015");
    expect(dmy("not a date")).toBe("not a date");
  });

  it("UNIT-CERT-6 the justified paragraph wraps into several lines and the page helpers return the next free line", async () => {
    const p = await startPage(serverEnv, 210, 297, 8);
    const long = "ಈ ಶಾಲೆಯು ಕರ್ನಾಟಕ ಪೌರ-ನಿಯಮಗಳ ಅಧಿನಿಯಮ ಅಥವಾ ಕರ್ನಾಟಕ ಪುರಸಭೆಗಳ ಅಧಿನಿಯಮ ಅಡಿಯಲ್ಲಿ ಹಾಗೂ ಹುದ್ದೆಗಳ ಮೀಸಲಾತಿ ಅಧಿನಿಯಮ ಅನ್ವಯ ನಿರ್ಧಿಷ್ಟಪಡಿಸಿದ ಒಂದು ದೊಡ್ಡ ನಗರ ಪ್ರದೇಶ";
    const y0 = 100, lineH = 7;
    const end = p.justified(long, 15, y0, 180, lineH, 12);
    const lines = Math.round((end - y0) / lineH);
    expect(lines).toBeGreaterThanOrEqual(2);
    expect(lines).toBeLessThanOrEqual(5);
    expect(p.justified("ಒಂದು", 15, y0, 180, lineH)).toBe(y0 + lineH);      // a short text is one line
  });
});
