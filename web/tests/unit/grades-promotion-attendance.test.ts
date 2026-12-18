import { describe, it, expect } from "vitest";
import { gradeOnPercent, gradeOnTwentyFive, gradeForMarks, nextClassId, attendancePercent } from "@/lib/reportCardData";
import { subjectGradeForMarks } from "@/config/school.config";
import { cleanMark, markValue } from "@/lib/markInput";

describe("UT-GR grading", () => {
  it.each([
    [100, "A+"], [90, "A+"], [89.99, "A"], [70, "A"], [69.99, "B+"], [50, "B+"], [49.99, "B"], [30, "B"], [29.99, "C"], [0, "C"],
  ])("UT-GR-1 gradeOnPercent(%s) = %s", (pct, grade) => {
    expect(gradeOnPercent(pct)).toBe(grade);
  });

  // FA papers are out of 25 (the school's scale): 23-25 A+, 20-22 A, 17-19 B+, 14-16 B, 11-13 C+, 0-10 C
  it.each([
    [25, "A+"], [23, "A+"], [22, "A"], [20, "A"], [19, "B+"], [17, "B+"], [16, "B"], [14, "B"], [13, "C+"], [11, "C+"], [10, "C"], [0, "C"],
  ])("UT-GR-2 gradeOnTwentyFive(%s) = %s", (marks, grade) => {
    expect(gradeOnTwentyFive(marks)).toBe(grade);
  });

  it("UT-GR-3 gradeForMarks uses the 25-mark scale only when max is 25; the Marks Entry sheet uses the same rule", () => {
    expect(gradeForMarks(18, 25)).toBe("B+");
    expect(gradeForMarks(21, 25)).toBe("A");
    expect(gradeForMarks(9, 25)).toBe("C");
    for (let m = 0; m <= 25; m++) expect(subjectGradeForMarks(m, 25)).toBe(gradeForMarks(m, 25));
    expect(gradeForMarks(36, 40)).toBe("A+");   // 90 %
    expect(gradeForMarks(28, 40)).toBe("A");    // 70 %
    expect(gradeForMarks(0, 40)).toBe("C");
    expect(gradeForMarks(45, 50)).toBe("A+");
  });

  it("UT-GR-5 a marks box: Ab for absent (counted as 0), digits otherwise", () => {
    for (const v of ["a", "ab", "AB", " Ab "]) expect(cleanMark(v, 25)).toBe("Ab");
    expect(cleanMark("12.345", 25)).toBe("12.34");
    expect(cleanMark("150", 100)).toBe("100");
    expect(cleanMark("", 25)).toBe("");
    expect(markValue("Ab")).toBe(0);
    expect(markValue("")).toBeNull();
  });

  it("UT-GR-4 gradeForMarks with max 0 or negative returns an empty grade", () => {
    expect(gradeForMarks(5, 0)).toBe("");
    expect(gradeForMarks(5, -10)).toBe("");
  });
});

describe("UT-NC next class (promotion)", () => {
  it.each([["BBS", "LKG"], ["LKG", "UKG"], ["UKG", "1"], ["1", "2"], ["2", "3"], ["3", "4"], ["4", "5"]])(
    "UT-NC-1 %s -> %s", (from, to) => { expect(nextClassId(from)).toBe(to); });

  it("UT-NC-2 Class 5, Navodaya and unknown ids have no next class", () => {
    expect(nextClassId("5")).toBeNull();
    expect(nextClassId("navodaya")).toBeNull();
    expect(nextClassId("")).toBeNull();
    expect(nextClassId("99")).toBeNull();
  });
});

const rec = (entries: { studentId: number; status: string }[]) => ({ id: 1, date: "2026-01-01", classId: "1", section: "A", entries }) as any;

describe("UT-AT attendance percent", () => {
  it("UT-AT-1 no records -> empty string (not 0%)", () => {
    expect(attendancePercent(1, [])).toBe("");
  });
  it("UT-AT-2 all present -> 100%", () => {
    expect(attendancePercent(1, [rec([{ studentId: 1, status: "Present" }]), rec([{ studentId: 1, status: "Present" }])])).toBe("100%");
  });
  it("UT-AT-3 mixed days are rounded to a whole percent", () => {
    const recs = [
      rec([{ studentId: 1, status: "Present" }]), rec([{ studentId: 1, status: "Present" }]), rec([{ studentId: 1, status: "Absent" }]),
    ];
    expect(attendancePercent(1, recs)).toBe("67%");
  });
  it("UT-AT-4 days where the student is not listed are ignored", () => {
    const recs = [rec([{ studentId: 2, status: "Absent" }]), rec([{ studentId: 1, status: "Present" }])];
    expect(attendancePercent(1, recs)).toBe("100%");
    expect(attendancePercent(3, recs)).toBe("");
  });
  it("UT-AT-5 any status other than Present (Late, Holiday) counts against the student", () => {
    // Documented behaviour: only the literal 'Present' counts as present.
    expect(attendancePercent(1, [rec([{ studentId: 1, status: "Present" }]), rec([{ studentId: 1, status: "Late" }])])).toBe("50%");
  });
});
