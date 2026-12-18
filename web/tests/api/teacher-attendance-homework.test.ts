// Teacher attendance (office only), homework photo + no past dates, the office-only endpoints a teacher must not call,
// and the fee receipt that always stays on one page.
import { describe, it, expect, afterAll } from "vitest";
import { get, post, del, upload } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { mint, teacherSession, parentSession, accountantSession, cookieHeader, superAdminToken } from "../helpers/session";
import { BASE } from "../helpers/env";

afterAll(() => cleanupTestData());

// covers: GET /api/super-admin/teacher-attendance
// covers: POST /api/super-admin/teacher-attendance
// covers: POST /api/teacher/homework/photo

const day = (n = 0) => new Date(Date.now() + n * 86400000).toISOString().split("T")[0];
const as = async (s: Parameters<typeof mint>[0]) => ({ cookie: cookieHeader(await mint(s)) });
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

describe("API-TATT teacher attendance", () => {
  it("API-TATT-1 mark a day, read it back, saving again updates the same day", async () => {
    const t1 = await makeTeacher(), t2 = await makeTeacher();
    const date = day(-2);
    const save = await post("/api/super-admin/teacher-attendance", { date, markedBy: "Tester", entries: [{ teacherId: t1.id, status: "Present" }, { teacherId: t2.id, status: "Absent" }] });
    expect(save.status).toBe(200);
    let rows = (await get(`/api/super-admin/teacher-attendance?date=${date}`)).json.teachers;
    expect(rows.find((r: any) => r.teacher_id === t1.id).status).toBe("Present");
    expect(rows.find((r: any) => r.teacher_id === t2.id).status).toBe("Absent");
    await post("/api/super-admin/teacher-attendance", { date, markedBy: "Tester", entries: [{ teacherId: t2.id, status: "Present" }] });
    rows = (await get(`/api/super-admin/teacher-attendance?date=${date}`)).json.teachers;
    expect(rows.find((r: any) => r.teacher_id === t2.id).status).toBe("Present");
    const hist = (await get(`/api/super-admin/teacher-attendance?teacherId=${t1.id}`)).json.records;
    expect(hist.some((r: any) => r.date.startsWith(date))).toBe(true);
  });

  it("API-TATT-2 future dates, other statuses, unknown teachers and empty lists are refused", async () => {
    const t = await makeTeacher();
    expect((await post("/api/super-admin/teacher-attendance", { date: day(3), entries: [{ teacherId: t.id, status: "Present" }] })).status).toBe(400);
    expect((await post("/api/super-admin/teacher-attendance", { date: day(0), entries: [{ teacherId: t.id, status: "Late" }] })).status).toBe(400);
    expect((await post("/api/super-admin/teacher-attendance", { date: day(0), entries: [{ teacherId: 99999999, status: "Present" }] })).status).toBe(400);
    expect((await post("/api/super-admin/teacher-attendance", { date: day(0), entries: [] })).status).toBe(400);
    expect((await post("/api/super-admin/teacher-attendance", { date: "bad", entries: [] })).status).toBe(400);
    expect((await get("/api/super-admin/teacher-attendance?date=bad")).status).toBe(400);
  });

  it("API-TATT-4 Absent is a full day (FA) and Half Day Absent a half day (HA); student attendance does not take HA", async () => {
    const t1 = await makeTeacher(), t2 = await makeTeacher();
    const date = day(-3);
    const save = await post("/api/super-admin/teacher-attendance", { date, markedBy: "Tester", entries: [{ teacherId: t1.id, status: "Absent" }, { teacherId: t2.id, status: "Half Day Absent" }] });
    expect(save.status, save.text).toBe(200);
    const rows = (await get(`/api/super-admin/teacher-attendance?date=${date}`)).json.teachers;
    expect(rows.find((r: any) => r.teacher_id === t1.id).status).toBe("Absent");
    expect(rows.find((r: any) => r.teacher_id === t2.id).status).toBe("Half Day Absent");
    const s = await makeStudent();
    const stu = await post("/api/super-admin/attendance", { date, classId: "1", section: "A", entries: [{ studentId: s.id, status: "Half Day Absent" }] });
    expect(stu.status).toBe(400);
  });

  it("API-TATT-3 the accountant may use it; a teacher and a parent may not", async () => {
    const t = await makeTeacher();
    const body = { date: day(-1), markedBy: "x", entries: [{ teacherId: t.id, status: "Present" }] };
    expect((await post("/api/super-admin/teacher-attendance", body, await as(accountantSession(1)))).status).toBe(200);
    expect((await get("/api/super-admin/teacher-attendance", await as(accountantSession(1)))).status).toBe(200);
    const tch = await as(teacherSession(t));
    expect((await get("/api/super-admin/teacher-attendance", tch)).status).toBe(403);
    expect((await post("/api/super-admin/teacher-attendance", body, tch)).status).toBe(403);
    expect((await get("/api/super-admin/teacher-attendance", await as(parentSession("9000000000")))).status).toBe(403);
  });
});

describe("API-HW homework photo and dates", () => {
  it("API-HW-1 a teacher uploads a photo, saves it with the homework, and reads it back", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const teacher = await as(teacherSession(t));
    const up = await upload("/api/teacher/homework/photo", "p.png", PNG, "image/png", "file", teacher);
    expect(up.status).toBe(200);
    expect(up.json.url).toMatch(/^\/api\/content\/uploads\/hw-.*\.png$/);
    const date = day(0), subject = uniq("Sub");
    expect((await post("/api/teacher/homework", { date, classId: "1", section: "A", subject, content: "Page 4", image: up.json.url }, teacher)).status).toBe(200);
    const back = (await get(`/api/teacher/homework?class=1&section=A&date=${date}`, teacher)).json.homework.find((h: any) => h.subject === subject);
    expect(back.image).toBe(up.json.url);
    await del(`/api/teacher/homework?class=1&section=A&date=${date}&subject=${encodeURIComponent(subject)}`, undefined, teacher);
  });

  it("API-HW-2 only real JPEG / PNG files; other roles may not use the route; a foreign image path is ignored", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const teacher = await as(teacherSession(t));
    expect((await upload("/api/teacher/homework/photo", "p.txt", Buffer.from("not an image"), "image/png", "file", teacher)).status).toBe(400);
    expect((await upload("/api/teacher/homework/photo", "p.png", PNG, "image/png", "file", await as(parentSession("9000000000")))).status).toBe(403);
    const date = day(0), subject = uniq("Sub");
    await post("/api/teacher/homework", { date, classId: "1", section: "A", subject, content: "x", image: "https://evil.example/x.png" }, teacher);
    const row = (await get(`/api/teacher/homework?class=1&section=A&date=${date}`, teacher)).json.homework.find((h: any) => h.subject === subject);
    expect(row.image ?? null).toBeNull();
    await del(`/api/teacher/homework?class=1&section=A&date=${date}&subject=${encodeURIComponent(subject)}`, undefined, teacher);
  });

  it("API-HW-2b a phone-sized photo (3 MB) uploads; one over 5 MB gets the friendly size message, not 'Request is too large'", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const teacher = await as(teacherSession(t));
    const big = (mb: number) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(mb * 1024 * 1024)]);
    expect((await upload("/api/teacher/homework/photo", "p.png", big(3), "image/png", "file", teacher)).status).toBe(200);
    const over = await upload("/api/teacher/homework/photo", "p.png", big(6), "image/png", "file", teacher);
    expect(over.status).toBe(413);
    expect(over.json.error).toMatch(/5MB/);
  });

  it("API-HW-3 homework for a day before today is refused; today and later are fine", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const teacher = await as(teacherSession(t));
    const past = await post("/api/teacher/homework", { date: day(-1), classId: "1", section: "A", subject: "Maths", content: "old" }, teacher);
    expect(past.status).toBe(400);
    expect(past.json.error).toMatch(/today or a later day/);
    const subject = uniq("Sub");
    expect((await post("/api/teacher/homework", { date: day(1), classId: "1", section: "A", subject, content: "tomorrow" }, teacher)).status).toBe(200);
    await del(`/api/teacher/homework?class=1&section=A&date=${day(1)}&subject=${encodeURIComponent(subject)}`, undefined, teacher);
  });
});

describe("API-TDB office-only lists are closed to a teacher", () => {
  it("API-TDB-1 enquiries, expenditure categories and staff roles answer 403 to a teacher (the web must not request them)", async () => {
    const t = await makeTeacher();
    const teacher = await as(teacherSession(t));
    for (const p of ["/api/super-admin/enquiries", "/api/super-admin/expenditure-categories", "/api/super-admin/staff-roles"]) {
      expect((await get(p, teacher)).status, p).toBe(403);
    }
  });
});

describe("API-RCPT the receipt always fills one page", () => {
  const pages = async (no: string) => {
    const r = await fetch(`${BASE}/api/pdf/receipt?receiptNo=${encodeURIComponent(no)}`, { headers: { cookie: cookieHeader(await superAdminToken()) } });
    const b = Buffer.from(await r.arrayBuffer());
    return { status: r.status, pages: (b.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length };
  };
  it("API-RCPT-1 one fee head and many fee heads both give exactly one page", async () => {
    const s = await makeStudent({ tuitionFee: 5000, sportsFee: 500, examinationFee: 500, uniformFee: 500, booksFee: 500, developmentFee: 500, otherFee: 500, annualDayFee: 500, culturalActivitiesFee: 500, admissionFee: 500, applicationFee: 500 });
    const heads: Record<string, number> = { fbTuitionFee: 100, fbSportsFee: 100, fbExaminationFee: 100, fbUniformFee: 100, fbBooksFee: 100, fbDevelopmentFee: 100, fbOther: 100, fbAnnualDayFee: 100, fbCulturalActivitiesFee: 100, fbAdmissionFee: 100, fbApplicationFee: 100 };
    const make = async (extra: Record<string, number>) => {
      const no = uniq("RCP");
      const amount = Object.values(extra).reduce((a, b) => a + b, 0);
      const r = await post("/api/super-admin/fee-collections", { studentId: s.id, studentName: s.name, class: "1", section: "A", school: "CUITA School", rollNo: "1", amount, paymentMode: "Cash", date: "2031-01-02", time: "10:00:00", receiptNo: no, collectedBy: "Tester", ...extra });
      expect(r.status).toBe(200);
      return no;
    };
    for (const extra of [{ fbTuitionFee: 100 }, heads]) {
      const p = await pages(await make(extra));
      expect(p.status).toBe(200);
      expect(p.pages).toBe(1);
    }
  });
});
