// UEX: the parent's and the teacher's "Upcoming Exams": the exam timetables of their classes that are not over yet
// (not marked Complete, end date today or later), the soonest first.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { get, post, patch, del, bearer, withCookie } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { one } from "../helpers/db";
import { mint, parentSession, teacherSession } from "../helpers/session";

// covers: GET /api/parent/upcoming-exams
// covers: GET /api/teacher/upcoming-exams
// covers: GET /api/mobile/children/[studentId]/upcoming-exams

const made: number[] = [];
let kid1: Awaited<ReturnType<typeof makeStudent>>, kid2: Awaited<ReturnType<typeof makeStudent>>, nav: Awaited<ReturnType<typeof makeStudent>>;
let later1: number, sooner1: number, done1: number, past1: number, for2: number, forNav: number;
let name: string;

async function addTimetable(classNum: string, startDate: string, endDate: string, examName = name) {
  const r = await post("/api/super-admin/exam-timetables", {
    examName, examMode: "written", scope: "class", classNum, startDate, endDate,
    entries: [{ subject: "English", date: startDate, startTime: "09:30", endTime: "12:00", maxMarks: 50 }, { subject: "Maths", date: endDate, startTime: "10:00", endTime: "12:30", maxMarks: 50 }],
  });
  expect(r.status, r.text).toBe(200);
  made.push(Number(r.json.id));
  return Number(r.json.id);
}
const ids = (exams: any[]) => exams.filter(e => e.examName === name).map(e => e.id);

beforeAll(async () => {
  name = uniq("UEX");
  kid1 = await makeStudent({ class: "1", section: "A" });
  kid2 = await makeStudent({ class: "2", section: "B" });
  nav = await makeStudent({ class: "4", section: "A", hasNavodaya: true });
  later1 = await addTimetable("1", "2098-03-10", "2098-03-12");
  sooner1 = await addTimetable("1", "2098-01-10", "2098-01-12");
  done1 = await addTimetable("1", "2098-02-10", "2098-02-12");
  past1 = await addTimetable("1", "2001-02-10", "2001-02-12");
  for2 = await addTimetable("2", "2098-01-20", "2098-01-22");
  forNav = await addTimetable("navodaya", "2098-04-01", "2098-04-02");
  expect((await patch(`/api/super-admin/exam-timetables/${done1}`, { isCompleted: true })).status).toBe(200);
});
afterAll(async () => { for (const id of made) await del(`/api/super-admin/exam-timetables/${id}`); cleanupTestData(); });

describe("API-UEX upcoming exams", () => {
  it("API-UEX-1 a parent sees the child's class exams, soonest first; not completed, past or other classes' exams", async () => {
    const r = await get(`/api/parent/upcoming-exams?studentId=${kid1.id}`, withCookie(await mint(parentSession(kid1.fatherPhone))));
    expect(r.status, r.text).toBe(200);
    expect(ids(r.json.exams)).toEqual([sooner1, later1]);
    const first = r.json.exams.find((e: any) => e.id === sooner1);
    expect(first).toMatchObject({ classId: "1", className: "Class 1", status: "Upcoming", startDate: "2098-01-10", endDate: "2098-01-12" });
    expect(first.daysToGo).toBeGreaterThan(0);
    expect(first.entries.map((e: any) => e.subject)).toEqual(["English", "Maths"]);
    expect(first.entries[0]).toMatchObject({ startTime: "09:30", endTime: "12:00", maxMarks: 50 });
    // the whole list is soonest first
    const starts = (r.json.exams as any[]).map(e => e.startDate);
    expect([...starts].sort()).toEqual(starts);
    expect((r.json.exams as any[]).every(e => e.endDate >= "2026-01-01")).toBe(true);
  });

  it("API-UEX-2 a Navodaya child also gets the Navodaya exams; another family's child is refused", async () => {
    const r = await get(`/api/parent/upcoming-exams?studentId=${nav.id}`, withCookie(await mint(parentSession(nav.fatherPhone))));
    expect(ids(r.json.exams)).toContain(forNav);
    expect((await get(`/api/parent/upcoming-exams?studentId=${kid2.id}`, withCookie(await mint(parentSession(kid1.fatherPhone))))).status).toBe(403);
    expect((await get(`/api/parent/upcoming-exams`, withCookie(await mint(parentSession(kid1.fatherPhone))))).status).toBe(400);
  });

  it("API-UEX-3 a teacher sees the exams of the assigned classes only; a parent cannot use the teacher list", async () => {
    const t = await makeTeacher({ classes: ["1", "2"] });
    const r = await get("/api/teacher/upcoming-exams", withCookie(await mint(teacherSession(t))));
    expect(r.status, r.text).toBe(200);
    expect(ids(r.json.exams)).toEqual([sooner1, for2, later1]);
    expect((r.json.exams as any[]).every(e => ["1", "2"].includes(e.classId))).toBe(true);
    const only2 = await makeTeacher({ classes: ["2"] });
    expect(ids((await get("/api/teacher/upcoming-exams", withCookie(await mint(teacherSession(only2))))).json.exams)).toEqual([for2]);
    expect((await get("/api/teacher/upcoming-exams", withCookie(await mint(parentSession(kid1.fatherPhone))))).status).toBe(403);
  });

  it("API-UEX-4 the parent app gets the same list", async () => {
    const gen = await post(`/api/super-admin/students/${kid1.id}/password`);
    const login = await post("/api/mobile/login", { username: kid1.fatherPhone, password: gen.json.password });
    expect(login.status, login.text).toBe(200);
    const r = await get(`/api/mobile/children/${kid1.id}/upcoming-exams`, bearer(login.json.token));
    expect(r.status, r.text).toBe(200);
    expect(ids(r.json.exams)).toEqual([sooner1, later1]);
    expect((await get(`/api/mobile/children/${kid2.id}/upcoming-exams`, bearer(login.json.token))).status).toBe(403);
  });

  it("API-UEX-5 an exam that has started but not ended is shown as Ongoing", async () => {
    const id = await addTimetable("2", "2020-01-01", "2099-12-31");
    const t = await makeTeacher({ classes: ["2"] });
    const e = (await get("/api/teacher/upcoming-exams", withCookie(await mint(teacherSession(t))))).json.exams.find((x: any) => x.id === id);
    expect(e).toMatchObject({ status: "Ongoing", daysToGo: 0 });
    expect(one("SELECT is_completed FROM exam_timetables WHERE id = ?", id)).toEqual({ is_completed: 0 });
  });
});
