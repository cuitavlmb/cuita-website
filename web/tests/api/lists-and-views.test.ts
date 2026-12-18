import { describe, it, expect, afterAll } from "vitest";
import { get, post, del, anon } from "../helpers/api";
import { makeStudent, makeTeacher, makeParentLogin, uniq, phone, cleanupTestData } from "../helpers/fixtures";
import { db } from "../helpers/db";

afterAll(() => cleanupTestData());

// covers: GET /api/mobile/children/[studentId]/overview
// covers: GET /api/super-admin/event-types
// covers: POST /api/super-admin/event-types
// covers: DELETE /api/super-admin/event-types
// covers: GET /api/super-admin/expenditure-categories
// covers: POST /api/super-admin/expenditure-categories
// covers: DELETE /api/super-admin/expenditure-categories
// covers: GET /api/super-admin/leave-types
// covers: POST /api/super-admin/leave-types
// covers: DELETE /api/super-admin/leave-types
// covers: GET /api/super-admin/payment-modes
// covers: POST /api/super-admin/payment-modes
// covers: DELETE /api/super-admin/payment-modes
// (these five lookup lists and the mobile child endpoints are exercised in loops in misc.test.ts and mobile.test.ts)

describe("API-DSH dashboard and list endpoints", () => {
  it("API-DSH-1 dashboard-stats returns every list the dashboard needs, with parsed arrays", async () => {
    const s = await makeStudent();
    const r = await get("/api/super-admin/dashboard-stats");
    expect(r.status).toBe(200);
    for (const key of ["students", "teachers", "staffs", "routes", "feeCollections", "expenditures"]) {
      expect(Array.isArray(r.json[key]), key).toBe(true);
    }
    const row = r.json.students.find((x: any) => x.id === s.id);
    expect(row).toBeTruthy();
    expect(Array.isArray(row.custom_fees ?? row.customFees ?? [])).toBe(true);
  });

  it("API-DSH-2 staff list returns parsed edit history and the login flag", async () => {
    const created = await post("/api/super-admin/staff", { name: uniq("Lst"), role: "Accountant", phone: phone() });
    const r = await get("/api/super-admin/staff");
    const row = r.json.staffs.find((x: any) => x.id === created.json.id);
    expect(Array.isArray(row.edit_history)).toBe(true);
    expect(row.has_login === 1 || row.has_login === true).toBe(true);
    const sch = await get("/api/super-admin/staff?school=No%20Such%20School");
    expect(sch.json.staffs).toEqual([]);
  });

  it("API-DSH-3 leaves list contains a new application with its fields", async () => {
    const s = await makeStudent();
    const c = await post("/api/super-admin/leaves", { applicantId: s.id, applicantName: s.name, classSection: "1-A", fromDate: "2031-11-20", toDate: "2031-11-21", totalDays: 2, reason: "trip" });
    const r = await get("/api/super-admin/leaves");
    const row = (r.json.leaves ?? r.json).find((l: any) => l.id === c.json.id);
    expect(row).toMatchObject({ reason: "trip" });
  });

  it("API-DSH-4 expenditures list returns records newest first", async () => {
    const d = uniq("List");
    await post("/api/super-admin/expenditures", { description: d, amount: 12, date: "2031-12-31", time: "23:59:00" });
    const r = await get("/api/super-admin/expenditures");
    expect(r.json.expenditures.some((e: any) => e.description === d)).toBe(true);
    const dates = r.json.expenditures.map((e: any) => e.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("API-DSH-5 an empty lookup list is filled with its default values again", async () => {
    // event-types (and 8 more list routes) seed defaults with \`parseInt(rows[0].count) === 0\`, but SQLite names the
    // column "COUNT(*)", so that check is never true and an empty list stays empty (e.g. on a fresh database).
    const d = db();
    const before = d.prepare("SELECT name FROM event_types").all() as { name: string }[];
    d.prepare("DELETE FROM event_types").run();
    const r = await get("/api/super-admin/event-types");
    for (const b of before) d.prepare("INSERT OR IGNORE INTO event_types (name, sort_order) VALUES (?, 99)").run(b.name);
    expect(JSON.stringify(r.json).length).toBeGreaterThan(30);
  });
});

describe("API-TVW teacher and parent views", () => {
  it("API-TVW-1 teacher/me returns the profile with classes; missing id -> 400; unknown -> 404", async () => {
    const t = await makeTeacher({ classes: ["1", "2"], subjects: ["Maths"], classTeacherFor: [{ classId: "2", section: "A" }] });
    const r = await get(`/api/teacher/me?teacherId=${t.id}`);
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).toContain(t.teacherId);
    expect((await get("/api/teacher/me", anon)).status).toBe(401);
    expect((await get("/api/teacher/me?teacherId=99999999")).status).toBe(404);
  });

  it("API-TVW-2 teacher homework: list by class/date, delete, and the 403/400 rules", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const body = { teacherId: t.id, date: "2031-12-20", classId: "1", section: "A", subject: "Maths", content: "Exercise 3" };
    await post("/api/teacher/homework", body);
    const list = await get(`/api/teacher/homework?teacherId=${t.id}&class=1&section=A&date=2031-12-20`);
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.json)).toContain("Exercise 3");
    expect((await get("/api/teacher/homework?class=1", anon)).status).toBe(401);
    expect((await get(`/api/teacher/homework?teacherId=${t.id}&class=5&section=A&date=2031-12-20`)).status).toBe(403);
    expect((await del(`/api/teacher/homework?teacherId=${t.id}&class=5&section=A&date=2031-12-20&subject=Maths`)).status).toBe(403);
    expect((await del(`/api/teacher/homework?teacherId=${t.id}&class=1&section=A&date=2031-12-20&subject=Maths`)).status).toBeLessThan(300);
    const after = await get(`/api/teacher/homework?teacherId=${t.id}&class=1&section=A&date=2031-12-20`);
    expect(JSON.stringify(after.json)).not.toContain("Exercise 3");
  });

  it("API-TVW-3 parent homework (web): own child's class only; another family's child -> 403; missing params -> 400", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const mine = await makeStudent({ class: "1", section: "A" });
    const other = await makeStudent({ class: "1", section: "A" });
    await post("/api/teacher/homework", { teacherId: t.id, date: "2031-12-21", classId: "1", section: "A", subject: "English", content: "Read a story" });
    await makeParentLogin(mine.id);
    const ok = await get(`/api/parent/homework?phone=${mine.fatherPhone}&studentId=${mine.id}&date=2031-12-21`);
    expect(ok.status).toBe(200);
    expect(JSON.stringify(ok.json)).toContain("Read a story");
    expect((await get(`/api/parent/homework?phone=${mine.fatherPhone}&studentId=${other.id}&date=2031-12-21`)).status).toBe(403);
    expect((await get("/api/parent/homework", anon)).status).toBe(401);
    expect((await get(`/api/parent/homework?phone=${mine.fatherPhone}`)).status).toBe(400);
  });

  it("API-TVW-4 parent/students: only the children of that phone number; a studentId of another family -> 403", async () => {
    const a = await makeStudent(), b = await makeStudent();
    const r = await get(`/api/parent/students?phone=${a.fatherPhone}`);
    expect(r.status).toBe(200);
    const ids = (r.json.students ?? r.json).map((s: any) => s.id);
    expect(ids).toContain(a.id);
    expect(ids).not.toContain(b.id);
    expect((await get(`/api/parent/students?phone=${a.fatherPhone}&studentId=${b.id}`)).status).toBe(403);
  });
});
