import { describe, it, expect } from "vitest";
import { buildReportCard, reportCardTitle, ANNUAL_BOX_TITLE, type BuildInput } from "@/lib/reportCardData";

const student = { id: 1, name: "ZZ_TEST Child", section: "A", class: "1" } as any;

// examMarks helper: marks[exam][subject] = [obtained, max] or a grade letter (grade-only subject)
function marks(table: Record<string, Record<string, [number, number] | string | { o: number; w: number; mo: number; mw: number }>>) {
  return Object.entries(table).map(([examType, subs], i) => ({
    id: i + 1, studentId: 1, classId: "1", section: "A", examType, academicYear: "2026-27", createdBy: "t", createdAt: "",
    subjects: Object.entries(subs).map(([subject, v]) => {
      if (typeof v === "string") return { subject, maxMarks: 0, obtainedMarks: 0, grade: v, isGradeSubject: true };
      if (Array.isArray(v)) return { subject, obtainedMarks: v[0], maxMarks: v[1] };
      return { subject, obtainedMarks: v.o + v.w, maxMarks: v.mo + v.mw, maxOral: v.mo, maxWritten: v.mw, obtainedOral: v.o, obtainedWritten: v.w };
    }),
  })) as any[];
}

function input(kind: BuildInput["kind"], examMarks: any[], over: Partial<BuildInput> = {}): BuildInput {
  return {
    student, kind, academicYear: "2026-27", classId: "1", section: "A", classLabel: "Class 1", nextClassLabel: "Class 2",
    subjects: ["English", "Maths"], gradeSubjects: [], examMarks, attendanceRecords: [], ...over,
  };
}

describe("UT-RC report card data", () => {
  it("UT-RC-1 sem1 has one block with FA-1, FA-2, SA-1, row totals, grades and no promotion", () => {
    const d = buildReportCard(input("sem1", marks({
      "FA-1": { English: [14, 15], Maths: [10, 15] },
      "FA-2": { English: [13, 15], Maths: [9, 15] },
      "SA-1": { English: [30, 40], Maths: [36, 40] },
    })));
    expect(d.semesters).toHaveLength(1);
    expect(d.semesters[0].title).toBe("FIRST SEMESTER");
    expect(d.semesters[0].exams).toEqual(["FA-1", "FA-2", "SA-1"]);
    const english = d.semesters[0].rows.find(r => r.name === "English")!;
    expect(english.exams.map(e => e.marks)).toEqual([14, 13, 30]);
    expect(english.exams.map(e => e.grade)).toEqual(["A+", "A", "A"]);   // 14/15, 13/15, 30/40 = 75 %
    expect(english.total).toBe(57);
    expect(english.totalGrade).toBe("A");                                 // 57/70 = 81 %
    expect(d.finalResult).toBeUndefined();
    expect(d.promoted).toBe("");
    expect(d.finalResult).toBeUndefined();
  });

  it("UT-RC-2 sem2 uses FA-3, FA-4, SA-2", () => {
    const d = buildReportCard(input("sem2", marks({ "FA-3": { English: [15, 15] }, "SA-2": { English: [40, 40] } })));
    expect(d.semesters[0].title).toBe("SECOND SEMESTER");
    expect(d.semesters[0].exams).toEqual(["FA-3", "FA-4", "SA-2"]);
  });

  it("UT-RC-3 annual = single 'ANNUAL EXAM' sheet (FA-3, FA-4, SA-2) with the final result box", () => {
    const d = buildReportCard(input("annual", marks({
      "FA-1": { English: [14, 15], Maths: [14, 15] }, "FA-2": { English: [14, 15], Maths: [14, 15] },
      "SA-1": { English: [30, 40], Maths: [40, 40] },
      "FA-3": { English: [14, 15], Maths: [14, 15] }, "FA-4": { English: [14, 15], Maths: [14, 15] },
      "SA-2": { English: [35, 40], Maths: [38, 40] },
    })));
    expect(d.semesters).toHaveLength(1);
    expect(d.semesters[0].title).toBe("ANNUAL EXAM");
    expect(d.semesters[0].exams).toEqual(["FA-3", "FA-4", "SA-2"]);
    expect(d.finalResult).toEqual({
      currentTotal: 73, currentMax: 80, previousTotal: 70, previousMax: 80, grandTotal: 143, grandMax: 160, percentage: "89.375",
    });
    expect(d.promoted).toBe("Class 2");
  });

  it("UT-RC-4 annual with SA-1 missing: grand total = SA-2 only, previous blank", () => {
    const d = buildReportCard(input("annual", marks({ "SA-2": { English: [35, 40], Maths: [38, 40] } })));
    expect(d.finalResult!.previousTotal).toBeNull();
    expect(d.finalResult!.currentTotal).toBe(73);
    expect(d.finalResult!.grandTotal).toBe(73);
    expect(d.finalResult!.grandMax).toBe(80);
    expect(d.finalResult!.percentage).toBe("91.25");
  });

  it("UT-RC-5 annual with no marks at all: blanks, never zeros or NaN", () => {
    const d = buildReportCard(input("annual", []));
    expect(d.finalResult!.currentTotal).toBeNull();
    expect(d.finalResult!.previousTotal).toBeNull();
    expect(d.finalResult!.grandTotal).toBeNull();
    expect(d.finalResult!.grandMax).toBe(0);
    expect(d.finalResult!.percentage).toBe("");
    for (const r of d.semesters[0].rows) { expect(r.total).toBeNull(); expect(r.totalGrade).toBe(""); }
  });

  it("UT-RC-6 grade-only subject shows its letter with no numeric marks", () => {
    const d = buildReportCard(input("sem1", marks({ "FA-1": { English: [14, 15], Drawing: "A" } }), { subjects: ["English", "Drawing"], gradeSubjects: ["Drawing"] }));
    const drawing = d.semesters[0].rows.find(r => r.name === "Drawing")!;
    expect(drawing.exams[0]).toEqual({ marks: null, grade: "A", max: null });
    expect(drawing.total).toBeNull();
  });

  it("UT-RC-7 Physical Education and Cursive are not table rows but feed the co-scholastic grades", () => {
    const d = buildReportCard(input("sem1", marks({ "FA-1": { English: [14, 15], "Physical Education": [45, 50], Cursive: "B+" } }),
      { subjects: ["English", "Physical Education", "Cursive"], gradeSubjects: ["Cursive"] }));
    expect(d.semesters[0].rows.map(r => r.name)).toEqual(["English"]);
    expect(d.partB[5].label).toBe("Physical Education");
    expect(d.partB[5].grade).toBe("A+");     // 45/50 = 90 %
    expect(d.partB[6].label).toBe("Cursive Hand Writing");
    expect(d.partB[6].grade).toBe("B+");
  });

  it("UT-RC-8 teacher-entered co-scholastic extras appear in Part B", () => {
    const d = buildReportCard(input("sem1", [], { extras: { coCurricular: "A", cultural: "B+", valuesMorals: "A+", communication: "B", discipline: "A" } }));
    expect(d.partB.slice(0, 5).map(p => p.grade)).toEqual(["A", "B+", "A+", "B", "A"]);
  });

  it("UT-RC-9 'Out of' uses the most common maximum used for that exam", () => {
    const d = buildReportCard(input("sem1", marks({ "FA-1": { English: [10, 20], Maths: [12, 20], Science: [5, 15] } }), { subjects: ["English", "Maths", "Science"] }));
    expect(d.semesters[0].max[0]).toBe(20);
  });

  it("UT-RC-10 falls back to the school default maximum (FA out of 25: 25/25/40) when an exam has no marks", () => {
    const d = buildReportCard(input("sem1", []));
    expect(d.semesters[0].max).toEqual([25, 25, 40]);
  });

  it("UT-RC-12 PE / Cursive: the Marks Entry grade wins; with no marks the grade chosen on the Report Card page is used", () => {
    const none = buildReportCard({ ...input("annual", []), extras: { pe: "A", cursive: "B+" } });
    expect(none.partB[5]).toMatchObject({ grade: "A" });
    expect(none.partB[6]).toMatchObject({ grade: "B+" });
    expect(none.peFromMarks).toBe(false);
  });

  it("UT-RC-11 oral + written subjects use the combined total (39/40)", () => {
    const d = buildReportCard(input("sem1", marks({ "SA-1": { English: { o: 9, w: 30, mo: 10, mw: 30 }, Maths: [35, 40] } })));
    const english = d.semesters[0].rows.find(r => r.name === "English")!;
    expect(english.exams[2]).toMatchObject({ marks: 39, max: 40 });
  });

  it("UT-RC-12 other students' and other years' marks are ignored", () => {
    const m = marks({ "FA-1": { English: [14, 15] } });
    m[0].studentId = 99;
    expect(buildReportCard(input("sem1", m)).semesters[0].rows[0].exams[0].marks).toBeNull();
    const m2 = marks({ "FA-1": { English: [14, 15] } });
    m2[0].academicYear = "2020-21";
    expect(buildReportCard(input("sem1", m2)).semesters[0].rows[0].exams[0].marks).toBeNull();
  });

  it("UT-RC-13 subject names match case-insensitively and ignoring spaces around them", () => {
    const m = marks({ "FA-1": { " english ": [14, 15] } });
    expect(buildReportCard(input("sem1", m)).semesters[0].rows[0].exams[0].marks).toBe(14);
  });

  it("UT-RC-14 summary row: scored/max, percent and grade per exam and overall", () => {
    const d = buildReportCard(input("sem1", marks({ "FA-1": { English: [15, 15], Maths: [15, 15] }, "SA-1": { English: [20, 40], Maths: [20, 40] } })));
    const s = d.semesters[0].summary;
    expect(s[0]).toMatchObject({ scored: 30, max: 30, pct: "100%", grade: "A+" });
    expect(s[1].scored).toBeNull();
    expect(s[2]).toMatchObject({ scored: 40, max: 80, pct: "50%", grade: "B+" });
    expect(s[3]).toMatchObject({ scored: 70, max: 110 });
  });

  it("UT-RC-15 attendance is filled from the attendance records", () => {
    const d = buildReportCard(input("sem1", [], { attendanceRecords: [{ id: 1, date: "2026-01-01", classId: "1", section: "A", entries: [{ id: 1, studentId: 1, status: "Present" }] } as any] }));
    expect(d.attendance).toBe("100%");
  });
});

describe("UT-RCT headings printed on the report card", () => {
  it("UT-RCT-1 the semester card says STATEMENT OF MARKS TERMINAL EXAM <year>, the annual card ANNUAL EXAM <year>", () => {
    expect(reportCardTitle("sem1", "2026-27")).toBe("STATEMENT OF MARKS TERMINAL EXAM 2026-27");
    expect(reportCardTitle("sem2", "2026-27")).toBe("STATEMENT OF MARKS TERMINAL EXAM 2026-27");
    expect(reportCardTitle("annual", "2026-27")).toBe("STATEMENT OF MARKS ANNUAL EXAM 2026-27");
    expect(reportCardTitle("annual", "2026-27")).not.toMatch(/REPORT CARD/);
  });
  it("UT-RCT-2 the result box of the annual card is headed ANNUAL PERFORMANCE OF THE YEAR", () => {
    expect(ANNUAL_BOX_TITLE).toBe("ANNUAL PERFORMANCE OF THE YEAR");
  });
});
