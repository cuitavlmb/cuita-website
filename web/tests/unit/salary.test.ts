// The salary rules from the requirements document.
// covers: src/lib/salary.ts
import { describe, it, expect } from "vitest";
import { computeSalary, daysInMonth, payMonth, schoolDate, normalizeTime, reminderWindowCovers, daysBetween, parseMonthKey } from "../../src/lib/salary";

describe("SAL-CALC salary deduction", () => {
  it("SAL-CALC-1 the document's example: 3 absent = 1 paid leave + 2 days deducted (30-day month, 30000 -> 28000)", () => {
    const r = computeSalary(30000, 3, 30);
    expect(r.paidLeave).toBe(1);
    expect(r.cutoff).toBe(2);
    expect(r.payable).toBe(28000);
  });
  it("SAL-CALC-2 0 or 1 absent day: nothing is deducted", () => {
    expect(computeSalary(30000, 0, 31)).toEqual({ paidLeave: 0, cutoff: 0, payable: 30000 });
    expect(computeSalary(30000, 1, 31)).toEqual({ paidLeave: 1, cutoff: 0, payable: 30000 });
  });
  it("SAL-CALC-3 the day value uses the real number of days: 31 (October), 30, 28 and 29 (February)", () => {
    expect(computeSalary(31000, 3, 31).payable).toBe(29000);   // 31000/31 = 1000 a day, 2 days off
    expect(computeSalary(30000, 3, 30).payable).toBe(28000);
    expect(computeSalary(28000, 3, 28).payable).toBe(26000);
    expect(computeSalary(29000, 3, 29).payable).toBe(27000);
    expect(computeSalary(30000, 3, 31).payable).toBe(Math.round(30000 - (30000 / 31) * 2));
  });
  it("SAL-CALC-4 never below zero, never above the actual salary, odd input is safe", () => {
    expect(computeSalary(1000, 40, 30).payable).toBe(0);
    expect(computeSalary(1000, 0, 30).payable).toBeLessThanOrEqual(1000);
    expect(computeSalary(-5, 3, 30).payable).toBe(0);
    expect(computeSalary(NaN as any, 3, 30).payable).toBe(0);
  });
  it("SAL-CALC-5 result is a whole rupee amount", () => {
    expect(Number.isInteger(computeSalary(17777, 5, 31).payable)).toBe(true);
  });
});

describe("SAL-HALF half days absent (HA = 0.5 day)", () => {
  it("SAL-HALF-1 the 1 paid leave covers up to one day in total, whole or half days (30-day month, 30000 = 1000 a day)", () => {
    expect(computeSalary(30000, 0.5, 30)).toEqual({ paidLeave: 0.5, cutoff: 0, payable: 30000 });    // 1 HA
    expect(computeSalary(30000, 1, 30)).toEqual({ paidLeave: 1, cutoff: 0, payable: 30000 });        // 2 HA
    expect(computeSalary(30000, 1.5, 30)).toEqual({ paidLeave: 1, cutoff: 0.5, payable: 29500 });    // 1 FA + 1 HA, or 3 HA
    expect(computeSalary(30000, 2.5, 30)).toEqual({ paidLeave: 1, cutoff: 1.5, payable: 28500 });    // 2 FA + 1 HA
  });
  it("SAL-HALF-2 only whole and half days are used", () => {
    expect(computeSalary(30000, 1.7, 30).cutoff).toBe(0.5);
  });
});

describe("SAL-MONTH which month is paid", () => {
  it("SAL-MONTH-1 days in month from the calendar, leap years included", () => {
    expect(daysInMonth(2026, 10)).toBe(31);
    expect(daysInMonth(2026, 11)).toBe(30);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
  });
  it("SAL-MONTH-2 the month shown is always the previous one, and it moves on by itself on the 1st", () => {
    expect(payMonth(new Date("2026-11-08T10:00:00Z")).key).toBe("2026-10");
    expect(payMonth(new Date("2026-11-30T10:00:00Z")).key).toBe("2026-10");
    expect(payMonth(new Date("2026-12-01T10:00:00Z")).key).toBe("2026-11");
    expect(payMonth(new Date("2026-11-08T10:00:00Z")).label).toBe("October 2026");
  });
  it("SAL-MONTH-3 January shows December of the year before", () => {
    const m = payMonth(new Date("2027-01-15T10:00:00Z"));
    expect(m.key).toBe("2026-12");
    expect(m.first).toBe("2026-12-01");
    expect(m.last).toBe("2026-12-31");
    expect(m.days).toBe(31);
  });
  it("SAL-MONTH-4 the school's day is the India day, not the UTC day (18:30 UTC is already tomorrow in India)", () => {
    expect(schoolDate(new Date("2026-11-30T18:30:00Z"))).toBe("2026-12-01");
    expect(payMonth(new Date("2026-11-30T18:30:00Z")).key).toBe("2026-11");
    expect(schoolDate(new Date("2026-11-30T18:29:00Z"))).toBe("2026-11-30");
  });
  it("SAL-MONTH-5 month keys are parsed strictly", () => {
    expect(parseMonthKey("2026-10")?.days).toBe(31);
    expect(parseMonthKey("2026-13")).toBeNull();
    expect(parseMonthKey("26-10")).toBeNull();
  });
});

describe("REM-TIME reminder time and days", () => {
  it("REM-TIME-1 times are accepted as 24 h or AM/PM", () => {
    expect(normalizeTime("10:00 AM")).toBe("10:00");
    expect(normalizeTime("10:00 pm")).toBe("22:00");
    expect(normalizeTime("12:05 AM")).toBe("00:05");
    expect(normalizeTime("12:30 PM")).toBe("12:30");
    expect(normalizeTime("9:05")).toBe("09:05");
    expect(normalizeTime("23:59")).toBe("23:59");
  });
  it("REM-TIME-2 bad times are refused", () => {
    for (const bad of ["", "25:00", "10:75", "ten", "13:00 PM", "0:30 AM"]) expect(normalizeTime(bad), bad).toBeNull();
  });
  it("REM-TIME-3 alerts start N days BEFORE the reminder date and run until that date (included), not before or after", () => {
    // due 20 Nov, 3 days before: 17, 18, 19 and 20 Nov
    expect(reminderWindowCovers("2026-11-20", 3, "2026-11-16")).toBe(false);
    expect(reminderWindowCovers("2026-11-20", 3, "2026-11-17")).toBe(true);
    expect(reminderWindowCovers("2026-11-20", 3, "2026-11-19")).toBe(true);
    expect(reminderWindowCovers("2026-11-20", 3, "2026-11-20")).toBe(true);
    expect(reminderWindowCovers("2026-11-20", 3, "2026-11-21")).toBe(true);   // overdue still covered
    expect(reminderWindowCovers("2026-11-20", 3, "2026-12-25")).toBe(true);
    // 0 days before: only on the date itself
    expect(reminderWindowCovers("2026-11-20", 0, "2026-11-19")).toBe(false);
    expect(reminderWindowCovers("2026-11-20", 0, "2026-11-20")).toBe(true);
    // across a month / year end
    expect(reminderWindowCovers("2027-01-02", 5, "2026-12-28")).toBe(true);
    expect(reminderWindowCovers("2027-01-02", 5, "2026-12-27")).toBe(false);
    expect(daysBetween("2026-11-17", "2026-11-20")).toBe(3);
    expect(reminderWindowCovers("not a date", 3, "2026-11-20")).toBe(false);
  });
});
