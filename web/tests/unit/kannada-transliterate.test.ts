import { describe, it, expect } from "vitest";
import { transliterate, classKn, suggestStudentKn } from "../../src/lib/kannadaTransliterate";

describe("UNIT-KN Kannada suggestions", () => {
  it("UNIT-KN-1 common names and places come out in Kannada", () => {
    expect(transliterate("Ravi Shetty")).toBe("ರವಿ ಶೆಟ್ಟಿ");
    expect(transliterate("Venkatesh Reddy")).toBe("ವೆಂಕಟೇಶ ರೆಡ್ಡಿ");
    expect(transliterate("Lakshmi")).toBe("ಲಕ್ಷ್ಮಿ");
    expect(transliterate("Taluk")).toBe("ತಾಲೂಕು");
    expect(transliterate("DISTRICT")).toBe("ಜಿಲ್ಲೆ");
    expect(transliterate("Naveen Kumar")).toBe("ನವೀನ್ ಕುಮಾರ್");
    expect(transliterate("Manjunath")).toBe("ಮಂಜುನಾಥ");
    expect(transliterate("Town Halli")).toBe("ಊರು ಹಳ್ಳಿ");
  });

  it("UNIT-KN-2 the result is Kannada only: no Latin letters are left, spaces and digits are kept, empty input is empty", () => {
    for (const n of ["Arjun Shetty", "Megala Karnara Hatti", "Savitha Bai", "K. M. Veena", "Priya Devi 2"]) {
      expect(transliterate(n), n).not.toMatch(/[A-Za-z]/);
    }
    expect(transliterate("  ")).toBe("");
    expect(transliterate(undefined)).toBe("");
    expect(transliterate("Class 3")).toContain("3");
    expect(transliterate("ರವಿ")).toBe("ರವಿ");                 // text already in Kannada is left alone
  });

  it("UNIT-KN-3 class names", () => {
    expect(classKn("LKG")).toBe("ಎಲ್.ಕೆ.ಜಿ");
    expect(classKn("ukg")).toBe("ಯು.ಕೆ.ಜಿ");
    expect(classKn("Class 3")).toBe("3ನೇ ತರಗತಿ");
    expect(classKn("3rd Standard")).toBe("3ನೇ ತರಗತಿ");
    expect(classKn("5")).toBe("5ನೇ ತರಗತಿ");
    expect(classKn("")).toBe("");
  });

  it("UNIT-KN-4 the six student fields are suggested together", () => {
    const k = suggestStudentKn({ name: "Arjun Shetty", fatherName: "Ravi Shetty", motherName: "Lakshmi", village: "Megala Karnara Hatti", taluk: "Taluk", city: "District" });
    expect(k.father).toBe("ರವಿ ಶೆಟ್ಟಿ");
    expect(k.taluk).toBe("ತಾಲೂಕು");
    expect(k.district).toBe("ಜಿಲ್ಲೆ");
    expect(Object.values(k).every(v => v.length > 0)).toBe(true);
  });
});
