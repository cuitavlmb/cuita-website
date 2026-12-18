// ABS: "Ab" (absent) in a subject, clearing a saved mark, and the report card's PE / Cursive / C+ grades.
import { describe, it, expect, afterAll } from "vitest";
import { get, post } from "../helpers/api";
import { makeStudent, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";

afterAll(() => cleanupTestData());

const exam = () => uniq("FA").slice(0, 20);
const body = (studentId: number, examType: string, subjectMarks: unknown[]) =>
  ({ studentId, examType, classId: "1", section: "A", academicYear: "2031-32", subjectMarks });

describe("API-ABS absent and clearing", () => {
  it("API-ABS-1 Ab is stored with 0 marks and the absent flag, and comes back as absent", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const ex = exam();
    const r = await post("/api/super-admin/exam-marks", body(s.id, ex, [
      { subject: "English", maxMarks: 25, obtainedMarks: 18 },
      { subject: "Maths", maxMarks: 25, obtainedMarks: 0, absent: true },
    ]));
    expect(r.status, r.text).toBe(200);
    expect(one("SELECT obtained_marks, is_absent FROM subject_marks WHERE exam_mark_id = ? AND subject = 'Maths'", r.json.id)).toEqual({ obtained_marks: 0, is_absent: 1 });
    const list = (await get(`/api/super-admin/exam-marks?class=1&section=A`)).json.examMarks.find((m: any) => m.id === r.json.id);
    const maths = list.subject_marks.find((x: any) => x.subject === "Maths");
    expect(maths.absent === true || maths.absent === 1).toBe(true);
    // the total counts Ab as 0
    const total = list.subject_marks.reduce((a: number, x: any) => a + Number(x.obtainedMarks), 0);
    expect(total).toBe(18);
  });

  it("API-ABS-2 saving again without a subject removes its old mark; an empty list removes them all", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const ex = exam();
    const r = await post("/api/super-admin/exam-marks", body(s.id, ex, [
      { subject: "English", maxMarks: 25, obtainedMarks: 18 }, { subject: "Maths", maxMarks: 25, obtainedMarks: 20 },
    ]));
    expect((await post("/api/super-admin/exam-marks", body(s.id, ex, [{ subject: "English", maxMarks: 25, obtainedMarks: 18 }]))).status).toBe(200);
    expect(count("subject_marks", "exam_mark_id = ?", r.json.id)).toBe(1);
    expect((await post("/api/super-admin/exam-marks", body(s.id, ex, []))).status).toBe(200);
    expect(count("subject_marks", "exam_mark_id = ?", r.json.id)).toBe(0);
  });

  it("API-ABS-3 sending to parents copies the absent flag; the parent app shows it", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const ex = exam();
    await post("/api/super-admin/exam-marks", body(s.id, ex, [{ subject: "Maths", maxMarks: 25, obtainedMarks: 0, absent: true }]));
    expect((await post("/api/super-admin/exam-marks/send", { classId: "1", section: "A", examType: ex, academicYear: "2031-32" })).status).toBe(200);
    const pm = one("SELECT id FROM parent_exam_marks WHERE student_id = ? AND exam_type = ?", s.id, ex);
    expect(one("SELECT is_absent FROM parent_subject_marks WHERE exam_mark_id = ?", pm.id)).toEqual({ is_absent: 1 });
    const gen = await post(`/api/super-admin/students/${s.id}/password`);
    const login = await post("/api/mobile/login", { username: s.fatherPhone, password: gen.json.password });
    const acad = await get(`/api/mobile/children/${s.id}/academics`, { authorization: `Bearer ${login.json.token}` });
    const subj = acad.json.exams.find((e: any) => e.examType === ex).subjects.find((x: any) => x.subject === "Maths");
    expect(subj.absent).toBe(true);
  });
});

describe("API-ABS oral and written apart", () => {
  const split = (o: number, w: number, extra: Record<string, unknown>) =>
    ({ subject: "English", maxOral: 10, maxWritten: 15, obtainedOral: o, obtainedWritten: w, ...extra });

  it("API-ABS-5 Ab in the oral only: the oral counts 0, the written mark counts; the subject is not absent", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const ex = exam();
    const r = await post("/api/super-admin/exam-marks", body(s.id, ex, [split(0, 12, { absentOral: true, absentWritten: false })]));
    expect(r.status, r.text).toBe(200);
    expect(one("SELECT obtained_marks, obtained_oral, obtained_written, is_absent, oral_absent, written_absent FROM subject_marks WHERE exam_mark_id = ?", r.json.id))
      .toEqual({ obtained_marks: 12, obtained_oral: 0, obtained_written: 12, is_absent: 0, oral_absent: 1, written_absent: 0 });
    const got = (await get(`/api/super-admin/exam-marks?class=1&section=A`)).json.examMarks.find((m: any) => m.id === r.json.id).subject_marks[0];
    expect(!!got.absentOral).toBe(true);
    expect(!!got.absentWritten).toBe(false);
    expect(!!got.absent).toBe(false);
    // a mark typed in the oral box is ignored while it is marked Ab (the part counts 0)
    const r2 = await post("/api/super-admin/exam-marks", body(s.id, ex, [split(9, 12, { absentOral: true })]));
    expect(one("SELECT obtained_marks FROM subject_marks WHERE exam_mark_id = ?", r2.json.id)).toEqual({ obtained_marks: 12 });
  });

  it("API-ABS-6 Ab in both parts: absent for the subject, 0 marks; sending to parents copies the part flags", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const ex = exam();
    const r = await post("/api/super-admin/exam-marks", body(s.id, ex, [split(0, 0, { absentOral: true, absentWritten: true, absent: true })]));
    expect(one("SELECT obtained_marks, is_absent, oral_absent, written_absent FROM subject_marks WHERE exam_mark_id = ?", r.json.id))
      .toEqual({ obtained_marks: 0, is_absent: 1, oral_absent: 1, written_absent: 1 });
    await post("/api/super-admin/exam-marks/send", { classId: "1", section: "A", examType: ex, academicYear: "2031-32" });
    const pm = one("SELECT id FROM parent_exam_marks WHERE student_id = ? AND exam_type = ?", s.id, ex);
    expect(one("SELECT is_absent, oral_absent, written_absent FROM parent_subject_marks WHERE exam_mark_id = ?", pm.id)).toEqual({ is_absent: 1, oral_absent: 1, written_absent: 1 });
  });

  it("API-ABS-7 an older app that sends only absent: true for an oral + written subject still means both parts", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const r = await post("/api/super-admin/exam-marks", body(s.id, exam(), [split(0, 0, { absent: true })]));
    expect(one("SELECT is_absent, oral_absent, written_absent FROM subject_marks WHERE exam_mark_id = ?", r.json.id)).toEqual({ is_absent: 1, oral_absent: 1, written_absent: 1 });
  });
});

describe("API-ABS report card grades", () => {
  it("API-ABS-4 PE / Cursive chosen on the Report Card page are saved; C+ is allowed; an unknown letter is refused", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const year = "2031-32";
    const r = await post("/api/super-admin/report-extras", { academicYear: year, classId: "1", rows: [{ studentId: s.id, coCurricular: "C+", pe: "A", cursive: "B+" }] });
    expect(r.status, r.text).toBe(200);
    const saved = (await get(`/api/super-admin/report-extras?year=${year}&student_id=${s.id}`)).json.extras[0];
    expect(saved).toMatchObject({ coCurricular: "C+", pe: "A", cursive: "B+" });
    // an older app that does not send pe / cursive keeps them
    await post("/api/super-admin/report-extras", { academicYear: year, classId: "1", rows: [{ studentId: s.id, coCurricular: "A" }] });
    expect((await get(`/api/super-admin/report-extras?year=${year}&student_id=${s.id}`)).json.extras[0]).toMatchObject({ coCurricular: "A", pe: "A", cursive: "B+" });
    expect((await post("/api/super-admin/report-extras", { academicYear: year, classId: "1", rows: [{ studentId: s.id, pe: "Z" }] })).status).toBe(400);
  });
});
