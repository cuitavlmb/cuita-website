import { describe, it, expect } from "vitest";
import { formatTime12, parseTime24, toTime24 } from "../../src/lib/time12";

describe("UNIT-TIME 12-hour times", () => {
  it("UNIT-TIME-1 24-hour values are shown with AM / PM", () => {
    expect(formatTime12("00:00")).toBe("12:00 AM");
    expect(formatTime12("09:05")).toBe("9:05 AM");
    expect(formatTime12("12:00")).toBe("12:00 PM");
    expect(formatTime12("13:30")).toBe("1:30 PM");
    expect(formatTime12("23:59:59")).toBe("11:59 PM");
    expect(formatTime12("10:00:00")).toBe("10:00 AM");
  });
  it("UNIT-TIME-2 text already in AM / PM is tidied; blanks and other text are left alone", () => {
    expect(formatTime12("10:00 AM")).toBe("10:00 AM");
    expect(formatTime12("2:15 pm")).toBe("2:15 PM");
    expect(formatTime12("")).toBe("");
    expect(formatTime12(null)).toBe("");
    expect(formatTime12(undefined)).toBe("");
    expect(formatTime12("--:--")).toBe("--:--");
    expect(formatTime12("25:00")).toBe("25:00");
  });
  it("UNIT-TIME-3 the 12-hour box converts to and from the stored 24-hour text without losing a minute", () => {
    for (let h = 0; h < 24; h++) for (const m of [0, 7, 30, 59]) {
      const t = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      const p = parseTime24(t)!;
      expect(p.hour).toBeGreaterThanOrEqual(1);
      expect(p.hour).toBeLessThanOrEqual(12);
      expect(toTime24(p)).toBe(t);
    }
    expect(toTime24({ hour: 12, minute: 0, pm: false })).toBe("00:00");
    expect(toTime24({ hour: 12, minute: 0, pm: true })).toBe("12:00");
    expect(parseTime24("")).toBeNull();
    expect(parseTime24("nope")).toBeNull();
    expect(parseTime24("24:00")).toBeNull();
  });
});
