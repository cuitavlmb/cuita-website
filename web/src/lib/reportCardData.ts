// Builds one report card's content (no drawing) from what the app already stores.
// The grade rules follow the school's printed card (web/public/report-card-*.html):
//  - 25-mark (FA) papers: 23-25 A+, 20-22 A, 17-19 B+, 14-16 B, 11-13 C+, 0-10 C
//  - everything else is graded on its percentage: 90/70/50/30
//  - a subject's row total is graded on its percentage of the maximum of the exams that have marks
// Anything without data stays empty: no zeros, no guesses.
import type { Student, StudentExamMark, AttendanceRecord } from "@/context/SuperAdminDataContext";
import { subjectGradeOf, subjectGradeForMarks, gradeOnTwentyFive as twentyFive, FA_MAX_MARKS } from "@/config/school.config";

export type CardKind = "sem1" | "sem2" | "annual";

// The headings printed on the report card
/** Title band: "STATEMENT OF MARKS TERMINAL EXAM 2026-27" for a semester card, "... ANNUAL EXAM ..." for the annual one. */
export const reportCardTitle = (kind: CardKind, academicYear: string) =>
  `STATEMENT OF MARKS ${kind === "annual" ? "ANNUAL" : "TERMINAL"} EXAM ${academicYear}`;
/** Heading of the result box on the annual card. */
export const ANNUAL_BOX_TITLE = "ANNUAL PERFORMANCE OF THE YEAR";

export const SEMESTER_EXAMS: { title: string; exams: string[]; defaultMax: number[] }[] = [
  { title: "FIRST SEMESTER",  exams: ["FA-1", "FA-2", "SA-1"], defaultMax: [FA_MAX_MARKS, FA_MAX_MARKS, 40] },
  { title: "SECOND SEMESTER", exams: ["FA-3", "FA-4", "SA-2"], defaultMax: [FA_MAX_MARKS, FA_MAX_MARKS, 40] },
];

export const PART_B_LABELS = [
  "Co-curricular Activity", "Cultural Activity", "Values and Morals", "Communication Skills",
  "Discipline", "Physical Education", "Cursive Hand Writing",
];

export interface ReportExtras {
  coCurricular?: string; cultural?: string; valuesMorals?: string; communication?: string; discipline?: string;
  /** chosen on the Report Card page; used only when Marks Entry has no PE / Cursive for the card's exams */
  pe?: string; cursive?: string;
}

export interface ExamCell { marks: number | null; grade: string; max: number | null; /** "Ab": absent (marks count as 0) */ absent?: boolean }
export interface SubjectRow { name: string; exams: ExamCell[]; total: number | null; totalGrade: string }
export interface SummaryCell { scored: number | null; max: number; pct: string; grade: string }
export interface SemesterBlock {
  title: string;
  exams: string[];
  max: number[];                 // "Out of" for FA-x, FA-y, SA-z
  rows: SubjectRow[];
  summary: SummaryCell[];        // 3 exams + overall
}
export interface FinalResult {
  currentTotal: number | null; currentMax: number;     // SA-2
  previousTotal: number | null; previousMax: number;   // SA-1
  grandTotal: number | null; grandMax: number;
  percentage: string;
}
export interface ReportCardData {
  kind: CardKind;
  finalResult?: FinalResult;     // annual card only
  academicYear: string;
  student: Student;
  className: string;             // e.g. "Class 1 / A"
  semesters: SemesterBlock[];
  partB: { label: string; grade: string }[];
  attendance: string;            // e.g. "92%" or ""
  promoted: string;              // next class, annual card only
  /** true when PE / Cursive come from Marks Entry (then the Report Card page shows them read-only) */
  peFromMarks?: boolean; cursiveFromMarks?: boolean;
}

const PE_RE = /physical\s*education|^p\.?\s?e\.?$/i;
const CURSIVE_RE = /cursive|hand\s*writing/i;

const trim1 = (n: number) => String(Math.round(n * 10) / 10);

export function gradeOnPercent(pct: number): string {
  return subjectGradeOf(pct);   // the scale lives in config/school.config.ts
}
/** FA papers (out of 25): 23-25 A+, 20-22 A, 17-19 B+, 14-16 B, 11-13 C+, 0-10 C. */
export function gradeOnTwentyFive(marks: number): string {
  return twentyFive(marks);
}
/** The same rule as the Marks Entry sheet (config/school.config.ts subjectGradeForMarks). */
export function gradeForMarks(marks: number, max: number): string {
  return subjectGradeForMarks(marks, max);
}

// The class that follows. Pre Nursery -> LKG -> UKG -> 1 ... 5; blank after Class 5 and for Navodaya.
const CLASS_ORDER = ["BBS", "LKG", "UKG", "1", "2", "3", "4", "5"];
export function nextClassId(classId: string): string | null {
  const i = CLASS_ORDER.indexOf(classId);
  return i >= 0 && i < CLASS_ORDER.length - 1 ? CLASS_ORDER[i + 1] : null;
}

// Share of marked days on which the student was present, over the academic year so far.
export function attendancePercent(studentId: number, records: AttendanceRecord[]): string {
  let marked = 0, present = 0;
  for (const r of records) {
    const e = r.entries.find(x => x.studentId === studentId);
    if (!e) continue;
    marked++;
    if (e.status === "Present") present++;
  }
  return marked === 0 ? "" : `${Math.round(present / marked * 100)}%`;
}

export interface BuildInput {
  student: Student;
  kind: CardKind;
  academicYear: string;
  classId: string;               // academic class (Navodaya follows its own)
  section: string;
  classLabel: string;            // display name of the student's class
  nextClassLabel: string;        // display name of the next class, "" if none
  subjects: string[];            // the class's allotted subjects, in order
  gradeSubjects: string[];       // of those, the grade-only ones
  examMarks: StudentExamMark[];  // any marks; filtered here
  extras?: ReportExtras;
  attendanceRecords: AttendanceRecord[];
}

export function buildReportCard(inp: BuildInput): ReportCardData {
  const { student, kind, academicYear, classId, section } = inp;

  const own = inp.examMarks.filter(m =>
    m.studentId === student.id && m.classId === classId && m.section === section && m.academicYear === academicYear);
  const lookup = (exam: string, subject: string) => {
    const m = own.find(x => x.examType === exam);
    const list = m ? (m.subjects ?? m.subjectMarks ?? []) : [];
    return list.find(s => s.subject.trim().toLowerCase() === subject.trim().toLowerCase());
  };

  const isPE = (n: string) => PE_RE.test(n.trim());
  const isCursive = (n: string) => CURSIVE_RE.test(n.trim());
  const tableSubjects = inp.subjects.filter(n => !isPE(n) && !isCursive(n));
  const isGradeOnly = (n: string) => inp.gradeSubjects.some(g => g.trim().toLowerCase() === n.trim().toLowerCase());

  // Annual shows the second term's sheet (FA-3, FA-4, SA-2); the first term is built only for the "previous exam" total
  const semIdx = kind === "sem1" ? [0] : [1];
  const built: SemesterBlock[] = (kind === "annual" ? [0, 1] : semIdx).map(si => {
    const def = SEMESTER_EXAMS[si];

    // "Out of": the most common maximum used for that exam, else the school's usual
    const max = def.exams.map((exam, ei) => {
      const counts = new Map<number, number>();
      for (const subj of tableSubjects) {
        const sm = lookup(exam, subj);
        if (sm && !sm.isGradeSubject && sm.grade == null && sm.maxMarks > 0 && sm.obtainedMarks != null) {
          counts.set(sm.maxMarks, (counts.get(sm.maxMarks) ?? 0) + 1);
        }
      }
      let best = def.defaultMax[ei], n = 0;
      counts.forEach((c, v) => { if (c > n) { n = c; best = v; } });
      return best;
    });

    const rows: SubjectRow[] = tableSubjects.map(name => {
      let total = 0, totalMax = 0, any = false;
      const exams: ExamCell[] = def.exams.map((exam, ei) => {
        const sm = lookup(exam, name);
        if (!sm) return { marks: null, grade: "", max: null };
        if (sm.isGradeSubject || sm.grade != null || isGradeOnly(name)) return { marks: null, grade: sm.grade ?? "", max: null };
        if (sm.obtainedMarks == null) return { marks: null, grade: "", max: null };
        any = true;
        total += sm.obtainedMarks;
        const own = sm.maxMarks > 0 ? sm.maxMarks : max[ei];
        totalMax += own;
        if (sm.absent) return { marks: 0, grade: "Ab", max: own, absent: true };   // absent: counted as 0, shown as Ab
        return { marks: sm.obtainedMarks, grade: gradeForMarks(sm.obtainedMarks, own), max: own };
      });
      return { name, exams, total: any ? total : null, totalGrade: any && totalMax > 0 ? gradeOnPercent(total / totalMax * 100) : "" };
    });

    const summary: SummaryCell[] = [];
    let allScored = 0, allMax = 0, allAny = false;
    def.exams.forEach((_, ei) => {
      const cells = rows.map(r => r.exams[ei]).filter(c => c.marks != null);
      const vals = cells.map(c => c.marks as number);
      const scored = vals.reduce((a, b) => a + b, 0);
      // Only papers that have a mark count towards the maximum, so an empty paper doesn't lower the percentage
      const mx = cells.reduce((a, c) => a + (c.max ?? max[ei]), 0);
      allScored += scored; allMax += mx;
      if (vals.length) allAny = true;
      summary.push(vals.length && mx > 0
        ? { scored, max: mx, pct: `${Math.round(scored / mx * 10000) / 100}%`, grade: gradeOnPercent(scored / mx * 100) }
        : { scored: null, max: mx, pct: "", grade: "" });
    });
    summary.push(allAny && allMax > 0
      ? { scored: allScored, max: allMax, pct: `${Math.round(allScored / allMax * 10000) / 100}%`, grade: gradeOnPercent(allScored / allMax * 100) }
      : { scored: null, max: allMax, pct: "", grade: "" });

    return { title: def.title, exams: def.exams, max, rows, summary };
  });

  const semesters = kind === "annual" ? [{ ...built[1], title: "ANNUAL EXAM" }] : built;

  let finalResult: FinalResult | undefined;
  if (kind === "annual") {
    const cur = built[1].summary[2], prev = built[0].summary[2];
    const curTotal = cur.scored ?? 0, prevTotal = prev.scored ?? 0;
    const grandMax = (cur.scored == null ? 0 : cur.max) + (prev.scored == null ? 0 : prev.max);
    const grandTotal = curTotal + prevTotal;
    finalResult = {
      currentTotal: cur.scored, currentMax: cur.max,
      previousTotal: prev.scored, previousMax: prev.max,
      grandTotal: cur.scored == null && prev.scored == null ? null : grandTotal,
      grandMax,
      percentage: grandMax > 0 ? String(Math.round(grandTotal / grandMax * 100000) / 1000) : "",
    };
  }

  // PE and Cursive: the letter if the subject is grade-only, else graded from its marks over the period
  const exams = (kind === "annual" ? [0, 1] : semIdx).flatMap(si => SEMESTER_EXAMS[si].exams);
  // what Marks Entry has for PE / Cursive, else the grade chosen on the Report Card page
  const gradeFromSubject = (match: (n: string) => boolean, chosen?: string): string => {
    const fromMarks = gradeFromMarks(match);
    return fromMarks || (chosen ?? "");
  };
  const gradeFromMarks = (match: (n: string) => boolean): string => {
    const name = inp.subjects.find(match);
    if (!name) return "";
    let scored = 0, mx = 0;
    let letter = "";
    for (const exam of exams) {
      const sm = lookup(exam, name);
      if (!sm) continue;
      if (sm.isGradeSubject || sm.grade != null) { if (sm.grade) letter = sm.grade; continue; }
      if (sm.obtainedMarks != null && sm.maxMarks > 0) { scored += sm.obtainedMarks; mx += sm.maxMarks; }
    }
    if (mx > 0) return gradeOnPercent(scored / mx * 100);
    return letter;
  };

  const x = inp.extras ?? {};
  const partB = [
    x.coCurricular ?? "", x.cultural ?? "", x.valuesMorals ?? "", x.communication ?? "", x.discipline ?? "",
    gradeFromSubject(isPE, x.pe), gradeFromSubject(isCursive, x.cursive),
  ].map((grade, i) => ({ label: PART_B_LABELS[i], grade }));

  return {
    peFromMarks: gradeFromMarks(isPE) !== "", cursiveFromMarks: gradeFromMarks(isCursive) !== "",
    kind, academicYear, student,
    className: `${inp.classLabel} / ${student.section}`,
    semesters, partB, finalResult,
    attendance: attendancePercent(student.id, inp.attendanceRecords),
    promoted: kind === "annual" ? inp.nextClassLabel : "",
  };
}

export { trim1 };
