import { describe, it, expect, afterAll } from "vitest";
import { get, post, put, patch, del } from "../helpers/api";
import { makeStudent, makeTeacher, makeTimetable, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, all, count } from "../helpers/db";
import { mint, teacherSession, accountantSession, parentSession, cookieHeader } from "../helpers/session";

afterAll(() => {
  cleanupTestData();
});

const YEAR = "2031-32";
const marksBody = (studentId: number, subjectMarks: any[], over: Record<string, unknown> = {}) =>
  ({ studentId, examType: "SA-1", classId: "1", section: "A", academicYear: YEAR, subjectMarks, ...over });

describe("API-EXT exam types", () => {
  it("API-EXT-1 the six default exam types exist, in order", async () => {
    const r = await get("/api/super-admin/exam-types");
    expect(r.json.examTypes.slice(0, 6)).toEqual(["FA-1", "FA-2", "SA-1", "FA-3", "FA-4", "SA-2"]);
  });
  it("API-EXT-2 add, duplicate, empty name", async () => {
    const name = uniq("Exam");
    expect((await post("/api/super-admin/exam-types", { name })).status).toBe(200);
    expect((await post("/api/super-admin/exam-types", { name })).status).toBe(400);
    expect((await post("/api/super-admin/exam-types", { name: "   " })).status).toBe(400);
    expect((await get("/api/super-admin/exam-types")).json.examTypes).toContain(name);
    await del("/api/super-admin/exam-types", { name });
  });
  it("API-EXT-3 default FA/SA types cannot be renamed or deleted", async () => {
    for (const name of ["FA-1", "FA-2", "SA-1", "FA-3", "FA-4", "SA-2"]) {
      expect((await put("/api/super-admin/exam-types", { oldName: name, newName: name + "x" })).status).toBe(400);
      expect((await del("/api/super-admin/exam-types", { name })).status).toBe(400);
    }
    expect((await get("/api/super-admin/exam-types")).json.examTypes).toContain("FA-1");
  });
  it("API-EXT-4 a custom type can be renamed and then deleted", async () => {
    const a = uniq("ExA"), b = uniq("ExB");
    await post("/api/super-admin/exam-types", { name: a });
    expect((await put("/api/super-admin/exam-types", { oldName: a, newName: b })).status).toBe(200);
    expect((await get("/api/super-admin/exam-types")).json.examTypes).toContain(b);
    expect((await del("/api/super-admin/exam-types", { name: b })).status).toBe(200);
    expect((await get("/api/super-admin/exam-types")).json.examTypes).not.toContain(b);
  });
  it("API-EXT-5 an exam type used by a timetable cannot be renamed or deleted", async () => {
    // The guard counts timetables with `SELECT COUNT(*)` and reads `.count`; SQLite names that column "COUNT(*)",
    // so the count is always 0 and the guard never triggers.
    const a = uniq("ExC"), b = uniq("ExD");
    await post("/api/super-admin/exam-types", { name: a });
    const tt = await makeTimetable({ examName: a, classNum: "2" });
    const rename = await put("/api/super-admin/exam-types", { oldName: a, newName: b });
    const remove = await del("/api/super-admin/exam-types", { name: rename.status === 200 ? b : a });
    await del(`/api/super-admin/exam-timetables/${tt}`);
    await del("/api/super-admin/exam-types", { name: a }); await del("/api/super-admin/exam-types", { name: b });
    expect(rename.status, "rename was allowed while a timetable uses the exam").toBe(400);
    expect(remove.status, "delete was allowed while a timetable uses the exam").toBe(400);
  });
});

describe("API-TTB exam timetables", () => {
  it("API-TTB-1 written-only timetable (default) stores entries with max marks", async () => {
    const id = await makeTimetable({ examName: "FA-2", classNum: "3", entries: [
      { subject: "Maths", date: "2031-07-01", startTime: "09:00", endTime: "11:00", maxMarks: 15 },
      { subject: "Drawing", date: "2031-07-02", startTime: "09:00", endTime: "11:00", maxMarks: 0 },
    ] });
    expect(one("SELECT exam_mode FROM exam_timetables WHERE id = ?", id).exam_mode).toBe("written");
    const rows = all("SELECT subject, max_marks, max_oral, max_written FROM exam_timetable_entries WHERE exam_timetable_id = ? ORDER BY id", id);
    expect(rows).toEqual([
      { subject: "Maths", max_marks: 15, max_oral: null, max_written: null },
      { subject: "Drawing", max_marks: 0, max_oral: null, max_written: null },
    ]);
  });

  it("API-TTB-2 oral + written timetable stores the split, oral times, and GET returns them", async () => {
    const id = await makeTimetable({
      examName: "SA-1", classNum: "4", examMode: "oral_written",
      entries: [{ subject: "English", date: "2031-09-01", startTime: "10:30", endTime: "12:30", oralStartTime: "14:00", oralEndTime: "15:30", maxOral: 10, maxWritten: 30, maxMarks: 40 }],
    });
    expect(one("SELECT exam_mode FROM exam_timetables WHERE id = ?", id).exam_mode).toBe("oral_written");
    const list = await get("/api/super-admin/exam-timetables");
    const tt = list.json.timetables.find((t: any) => t.id === id);
    expect(tt.exam_mode).toBe("oral_written");
    expect(tt.entries[0]).toMatchObject({ subject: "English", maxOral: 10, maxWritten: 30, maxMarks: 40, oralStartTime: "14:00", oralEndTime: "15:30" });
  });

  it("API-TTB-3 an invalid exam mode falls back to written", async () => {
    const id = await makeTimetable({ examMode: "banana", classNum: "5" });
    expect(one("SELECT exam_mode FROM exam_timetables WHERE id = ?", id).exam_mode).toBe("written");
  });

  it("API-TTB-4 PUT replaces all entries and the mode; the id is kept", async () => {
    const id = await makeTimetable({ classNum: "2" });
    const r = await put(`/api/super-admin/exam-timetables/${id}`, {
      examName: "FA-1", classNum: "2", scope: "class", startDate: "2031-06-01", endDate: "2031-06-09", examMode: "oral_written",
      entries: [
        { subject: "Hindi", date: "2031-06-03", startTime: "10:00", endTime: "12:00", oralStartTime: "14:00", oralEndTime: "15:00", maxOral: 5, maxWritten: 10, maxMarks: 15 },
        { subject: "Maths", date: "2031-06-04", startTime: "10:00", endTime: "12:00", maxMarks: 15 },
      ],
    });
    expect(r.status).toBe(200);
    const rows = all("SELECT subject, max_oral, max_written FROM exam_timetable_entries WHERE exam_timetable_id = ? ORDER BY id", id);
    expect(rows).toEqual([{ subject: "Hindi", max_oral: 5, max_written: 10 }, { subject: "Maths", max_oral: null, max_written: null }]);
    expect(one("SELECT exam_mode, end_date FROM exam_timetables WHERE id = ?", id)).toMatchObject({ exam_mode: "oral_written", end_date: "2031-06-09" });
  });

  it("API-TTB-5 PATCH marks a timetable complete and reopens it", async () => {
    const id = await makeTimetable({ classNum: "2" });
    await patch(`/api/super-admin/exam-timetables/${id}`, { isCompleted: true });
    expect(one("SELECT is_completed FROM exam_timetables WHERE id = ?", id).is_completed).toBe(1);
    await patch(`/api/super-admin/exam-timetables/${id}`, { isCompleted: false });
    expect(one("SELECT is_completed FROM exam_timetables WHERE id = ?", id).is_completed).toBe(0);
  });

  it("API-TTB-6 DELETE removes the timetable and its entries (cascade)", async () => {
    const id = await makeTimetable({ classNum: "2" });
    expect(count("exam_timetable_entries", "exam_timetable_id = ?", id)).toBe(1);
    expect((await del(`/api/super-admin/exam-timetables/${id}`)).status).toBe(200);
    expect(count("exam_timetables", "id = ?", id)).toBe(0);
    expect(count("exam_timetable_entries", "exam_timetable_id = ?", id)).toBe(0);
  });

  it("API-TTB-7 a timetable with an empty subject list is accepted but has no entries", async () => {
    const id = await makeTimetable({ classNum: "2", entries: [] });
    expect(count("exam_timetable_entries", "exam_timetable_id = ?", id)).toBe(0);
  });

  it("API-TTB-8 missing start/end date is rejected with a clear error", async () => {
    const r = await post("/api/super-admin/exam-timetables", { examName: "FA-1", classNum: "1", entries: [] });
    expect(r.status).toBe(400);
  });
});

describe("API-MRK exam marks (oral + written)", () => {
  it("API-MRK-1 a plain subject keeps obtained <= max (99 of 40 is stored as 40)", async () => {
    const s = await makeStudent();
    const r = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 99 }]));
    expect(r.status).toBe(200);
    expect(one("SELECT max_marks, obtained_marks, max_oral FROM subject_marks WHERE exam_mark_id = ?", r.json.id)).toMatchObject({ max_marks: 40, obtained_marks: 40, max_oral: null });
  });

  it("API-MRK-2 oral + written: each part is capped at its own maximum and the totals are the sum (9 + 99 -> 9 + 30 = 39)", async () => {
    const s = await makeStudent();
    const r = await post("/api/super-admin/exam-marks", marksBody(s.id, [
      { subject: "English", maxOral: 10, maxWritten: 30, obtainedOral: 9, obtainedWritten: 99, maxMarks: 1, obtainedMarks: 1 },
    ]));
    expect(r.status).toBe(200);
    expect(one("SELECT * FROM subject_marks WHERE exam_mark_id = ?", r.json.id)).toMatchObject({
      max_marks: 40, obtained_marks: 39, max_oral: 10, max_written: 30, obtained_oral: 9, obtained_written: 30,
    });
  });

  it("API-MRK-3 negative oral/written marks are raised to 0", async () => {
    const s = await makeStudent();
    const r = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "English", maxOral: 10, maxWritten: 30, obtainedOral: -5, obtainedWritten: -1 }]));
    expect(one("SELECT obtained_oral, obtained_written, obtained_marks FROM subject_marks WHERE exam_mark_id = ?", r.json.id)).toEqual({ obtained_oral: 0, obtained_written: 0, obtained_marks: 0 });
  });

  it("API-MRK-4 only oral entered (written missing) counts the missing part as 0", async () => {
    const s = await makeStudent();
    const r = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "English", maxOral: 10, maxWritten: 30, obtainedOral: 8 }]));
    expect(one("SELECT obtained_oral, obtained_written, obtained_marks FROM subject_marks WHERE exam_mark_id = ?", r.json.id)).toEqual({ obtained_oral: 8, obtained_written: 0, obtained_marks: 8 });
  });

  it("API-MRK-5 grade subject stores max 0, obtained 0 and the grade; oral fields are ignored", async () => {
    const s = await makeStudent();
    const r = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Drawing", isGradeSubject: true, grade: "A", maxOral: 10, maxWritten: 30 }]));
    expect(one("SELECT max_marks, obtained_marks, grade, max_oral FROM subject_marks WHERE exam_mark_id = ?", r.json.id)).toEqual({ max_marks: 0, obtained_marks: 0, grade: "A", max_oral: null });
  });

  it("API-MRK-6 saving again for the same student/exam replaces the subjects (one header, new rows)", async () => {
    const s = await makeStudent();
    const first = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 10 }, { subject: "Science", maxMarks: 40, obtainedMarks: 11 }]));
    const second = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 30 }]));
    expect(second.json.id).toBe(first.json.id);
    expect(count("student_exam_marks", "student_id = ? AND exam_type = 'SA-1'", s.id)).toBe(1);
    expect(all("SELECT subject, obtained_marks FROM subject_marks WHERE exam_mark_id = ?", first.json.id)).toEqual([{ subject: "Maths", obtained_marks: 30 }]);
  });

  it("API-MRK-7 GET returns the split fields, nulls for total-only subjects, and the totals", async () => {
    const s = await makeStudent();
    await post("/api/super-admin/exam-marks", marksBody(s.id, [
      { subject: "English", maxOral: 10, maxWritten: 30, obtainedOral: 7, obtainedWritten: 25 },
      { subject: "Maths", maxMarks: 40, obtainedMarks: 33 },
    ]));
    const g = await get(`/api/super-admin/exam-marks?student_id=${s.id}`);
    const subs = g.json.examMarks[0].subject_marks as any[];
    expect(subs.find(x => x.subject === "English")).toMatchObject({ maxMarks: 40, obtainedMarks: 32, maxOral: 10, maxWritten: 30, obtainedOral: 7, obtainedWritten: 25 });
    expect(subs.find(x => x.subject === "Maths")).toMatchObject({ maxMarks: 40, obtainedMarks: 33, maxOral: null, obtainedWritten: null });
  });

  it("API-MRK-8 required fields: studentId, examType, classId, section -> 400", async () => {
    for (const missing of ["studentId", "examType", "classId", "section"]) {
      const body: any = marksBody(1, []);
      delete body[missing];
      expect((await post("/api/super-admin/exam-marks", body)).status).toBe(400);
    }
  });

  it("API-MRK-9 a teacher can only save marks for an assigned class (403 otherwise)", async () => {
    const t = await makeTeacher({ classes: ["2"], subjects: ["Maths"] });
    const s = await makeStudent({ class: "2" });
    const denied = await post("/api/super-admin/exam-marks", { ...marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 1 }], { classId: "1" }), teacherId: t.id });
    expect(denied.status).toBe(403);
    const ok = await post("/api/super-admin/exam-marks", { ...marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 1 }], { classId: "2" }), teacherId: t.id });
    expect(ok.status).toBe(200);
    expect(one("SELECT created_by FROM student_exam_marks WHERE id = ?", ok.json.id).created_by).toBe(t.name);
  });

  it("API-MRK-10 GET with a teacher id hides classes the teacher is not assigned to", async () => {
    const t = await makeTeacher({ classes: ["2"], subjects: ["Maths"] });
    const r = await get(`/api/super-admin/exam-marks?class=1&teacherId=${t.id}`);
    expect(r.status).toBe(403);
  });

  it("API-MRK-11 negative total-only marks are rejected or raised to 0", async () => {
    const s = await makeStudent();
    const r = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: -7 }]));
    const row = one("SELECT obtained_marks FROM subject_marks WHERE exam_mark_id = ?", r.json.id);
    expect(r.status === 400 || (row && row.obtained_marks >= 0)).toBe(true);
  });

  it("API-MRK-12 marks for a student that does not exist return a clear 4xx, not a raw database error", async () => {
    const r = await post("/api/super-admin/exam-marks", marksBody(99999999, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 1 }]));
    expect(r.status).toBeLessThan(500);
  });

  it("API-MRK-13 marks can be saved for a student who is not in that class", async () => {
    const s = await makeStudent({ class: "1" });
    const r = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 1 }], { classId: "5" }));
    expect(r.status).toBeGreaterThanOrEqual(400);   // expected: rejected; today: accepted
  });

  it("API-MRK-14 student_exam_marks has a unique row per student/exam/class/section/year", async () => {
    const s = await makeStudent();
    await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 1 }]));
    await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 2 }]));
    await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 3 }], { examType: "FA-1" }));
    expect(count("student_exam_marks", "student_id = ?", s.id)).toBe(2);
  });
});

describe("API-RPX report extras (co-scholastic grades)", () => {
  it("API-RPX-1 saves valid grades, rejects invalid ones with 400, skips unknown students", async () => {
    const s = await makeStudent();
    const ok = await post("/api/super-admin/report-extras", { academicYear: YEAR, classId: "1", rows: [{ studentId: s.id, coCurricular: "A+", cultural: "B", valuesMorals: "A", communication: "C", discipline: "B+" }] });
    expect(ok.status).toBe(200);
    expect(one("SELECT co_curricular, cultural, discipline FROM student_report_extras WHERE student_id = ? AND academic_year = ?", s.id, YEAR)).toEqual({ co_curricular: "A+", cultural: "B", discipline: "B+" });
    const bad = await post("/api/super-admin/report-extras", { academicYear: YEAR, classId: "1", rows: [{ studentId: s.id, coCurricular: "Z" }] });
    expect(bad.status).toBe(400);
    const unknown = await post("/api/super-admin/report-extras", { academicYear: YEAR, classId: "1", rows: [{ studentId: 99999999, coCurricular: "A" }] });
    expect(unknown.status).toBe(200);
  });
  it("API-RPX-2 GET returns what was saved", async () => {
    const s = await makeStudent();
    await post("/api/super-admin/report-extras", { academicYear: YEAR, classId: "1", rows: [{ studentId: s.id, cultural: "A" }] });
    const r = await get(`/api/super-admin/report-extras?year=${YEAR}&student_id=${s.id}`);
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).toContain('"A"');
  });
});

describe("API-SND Send marks to Parent", () => {
  const as = async (sess: Parameters<typeof mint>[0]) => ({ cookie: cookieHeader(await mint(sess)) });
  const sendBody = { classId: "1", section: "A", examType: "SA-1", academicYear: YEAR };
  const parentView = async (phone: string, id: number) => (await get(`/api/super-admin/exam-marks?student_id=${id}`, await as(parentSession(phone)))).json.examMarks;
  const staffView = async (id: number) => (await get(`/api/super-admin/exam-marks?student_id=${id}`)).json.examMarks;

  it("API-SND-1 saved marks are visible to staff at once and flagged unsent; the parent sees nothing until Send, then exactly what was sent", async () => {
    const s = await makeStudent();
    const r = await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 30 }]));
    expect(r.status).toBe(200);
    const staff = await staffView(s.id);
    expect(staff).toHaveLength(1);
    expect(staff[0].unsent).toBe(1);
    expect(await parentView(s.fatherPhone, s.id)).toHaveLength(0);
    const sent = await post("/api/super-admin/exam-marks/send", sendBody);
    expect(sent.status).toBe(200);
    expect(sent.json.sent).toBeGreaterThanOrEqual(1);
    expect((await staffView(s.id))[0].unsent).toBe(0);
    const seen = await parentView(s.fatherPhone, s.id);
    expect(seen).toHaveLength(1);
    expect(seen[0].subject_marks[0].obtainedMarks).toBe(30);
    // an edit is visible to staff at once and makes it unsent again, but the parent keeps the LAST SENT marks
    await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 35 }]));
    expect((await staffView(s.id))[0].subject_marks[0].obtainedMarks).toBe(35);
    expect((await staffView(s.id))[0].unsent).toBe(1);
    expect((await parentView(s.fatherPhone, s.id))[0].subject_marks[0].obtainedMarks).toBe(30);
    await post("/api/super-admin/exam-marks/send", sendBody);
    expect((await parentView(s.fatherPhone, s.id))[0].subject_marks[0].obtainedMarks).toBe(35);
    expect(count("parent_exam_marks", "student_id = ?", s.id)).toBe(1);            // updated in place, not duplicated
  });

  it("API-SND-2 saving the very same marks again is not an edit (Send stays disabled)", async () => {
    const s = await makeStudent();
    const body = marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 30 }]);
    await post("/api/super-admin/exam-marks", body);
    await post("/api/super-admin/exam-marks/send", sendBody);
    await post("/api/super-admin/exam-marks", body);
    expect((await staffView(s.id))[0].unsent).toBe(0);
  });

  it("API-SND-3 a teacher cannot send; an accountant can both save and send; bad requests are refused", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const s = await makeStudent();
    expect((await post("/api/super-admin/exam-marks/send", sendBody, await as(teacherSession(t)))).status).toBe(403);
    expect((await post("/api/super-admin/exam-marks/send", sendBody, await as(parentSession(s.fatherPhone)))).status).toBe(403);
    const acc = await as(accountantSession(1));
    expect((await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 20 }]), acc)).status).toBe(200);
    expect((await post("/api/super-admin/exam-marks/send", sendBody, acc)).status).toBe(200);
    expect((await parentView(s.fatherPhone, s.id))[0].subject_marks[0].obtainedMarks).toBe(20);
    expect((await post("/api/super-admin/exam-marks/send", { classId: "1" })).status).toBe(400);
  });

  it("API-SND-4 a teacher's save never reaches the parent either", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const s = await makeStudent();
    const th = await as(teacherSession(t));
    expect((await post("/api/super-admin/exam-marks", marksBody(s.id, [{ subject: "Maths", maxMarks: 40, obtainedMarks: 25 }]), th)).status).toBe(200);
    expect(await staffView(s.id)).toHaveLength(1);
    expect(await parentView(s.fatherPhone, s.id)).toHaveLength(0);
  });
});
