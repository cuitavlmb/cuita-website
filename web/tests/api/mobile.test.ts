import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { get, post, del, bearer, api } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";

// Two families: A has a child in a class that has a class teacher; B is a different family.
let classId = "";
let famA: { id: number; phone: string; token: string; password: string };
let famB: { id: number; phone: string; token: string };
let teacherId = 0;

async function loginFor(studentId: number, phone: string) {
  const gen = await post(`/api/super-admin/students/${studentId}/password`);
  const r = await post("/api/mobile/login", { username: phone, password: gen.json.password });
  return { r, password: gen.json.password as string };
}

beforeAll(async () => {
  const c = await post("/api/super-admin/classes", { name: uniq("MobClass").replace(/_/g, " "), sections: ["A"] });
  classId = c.json.id;
  const t = await makeTeacher({ classes: [classId], classTeacherFor: [{ classId, section: "A" }] });
  teacherId = t.id;
  const a = await makeStudent({ class: classId, section: "A", tuitionFee: 10000, hostelFee: 5000, vanFee: 0, customFees: [{ name: "Trip", amount: 300, discount: 0 }] });
  const b = await makeStudent({ class: classId, section: "A" });
  const la = await loginFor(a.id, a.fatherPhone), lb = await loginFor(b.id, b.fatherPhone);
  famA = { id: a.id, phone: a.fatherPhone, token: la.r.json.token, password: la.password };
  famB = { id: b.id, phone: b.fatherPhone, token: lb.r.json.token };
});
afterAll(async () => {
  cleanupTestData();
  await del("/api/super-admin/classes", { id: classId });
});

describe("API-MOB login and session", () => {
  it("API-MOB-1 login returns a 64-hex token, the parent and the children (own child only)", async () => {
    expect(famA.token).toMatch(/^[0-9a-f]{64}$/);
    const r = await post("/api/mobile/login", { username: famA.phone, password: famA.password });
    expect(r.status).toBe(200);
    expect(r.json.parent.phone).toBe(famA.phone);
    expect(r.json.children.map((c: any) => c.id)).toEqual([famA.id]);
    expect(r.json.children[0]).toMatchObject({ class: classId, section: "A" });
    expect(count("mobile_sessions", "phone = ?", famA.phone)).toBeGreaterThanOrEqual(1);
  });

  it("API-MOB-2 wrong password / unknown phone -> 401; missing fields -> 400", async () => {
    expect((await post("/api/mobile/login", { username: famA.phone, password: "wrong" })).status).toBe(401);
    expect((await post("/api/mobile/login", { username: "0000000001", password: "x" })).status).toBe(401);
    expect((await post("/api/mobile/login", { username: "", password: "" })).status).toBe(400);
  });

  it("API-MOB-3 a parent whose children are all inactive gets 404 with a helpful message", async () => {
    const s = await makeStudent({ class: classId, section: "A" });
    const gen = await post(`/api/super-admin/students/${s.id}/password`);
    await (await import("../helpers/api")).patch(`/api/super-admin/students/${s.id}`, { isActive: false });
    const r = await post("/api/mobile/login", { username: s.fatherPhone, password: gen.json.password });
    expect(r.status).toBe(404);
    expect(r.json.error).toMatch(/No active student/);
  });

  it("API-MOB-4 /me needs a valid token (401 without one, with a short one, with a random 64-hex one)", async () => {
    expect((await get("/api/mobile/me")).status).toBe(401);
    expect((await get("/api/mobile/me", bearer("abc"))).status).toBe(401);
    expect((await get("/api/mobile/me", bearer("a".repeat(64)))).status).toBe(401);
    const ok = await get("/api/mobile/me", bearer(famA.token));
    expect(ok.status).toBe(200);
    expect(JSON.stringify(ok.json)).toContain(famA.phone);
  });

  it("API-MOB-5 an expired session is refused and removed", async () => {
    const l = await loginFor((await makeStudent({ class: classId, section: "A" })).id, "");
    void l;
    const s = await makeStudent({ class: classId, section: "A" });
    const { r } = await loginFor(s.id, s.fatherPhone);
    const token = r.json.token as string;
    (await import("../helpers/db")).db().prepare("UPDATE mobile_sessions SET expires_at = ? WHERE token = ?").run(new Date(Date.now() - 1000).toISOString(), token);
    expect((await get("/api/mobile/me", bearer(token))).status).toBe(401);
    expect(count("mobile_sessions", "token = ?", token)).toBe(0);
  });

  it("API-MOB-6 logout invalidates the token", async () => {
    const s = await makeStudent({ class: classId, section: "A" });
    const { r } = await loginFor(s.id, s.fatherPhone);
    const token = r.json.token as string;
    expect((await get("/api/mobile/me", bearer(token))).status).toBe(200);
    expect((await post("/api/mobile/logout", {}, bearer(token))).status).toBe(200);
    expect((await get("/api/mobile/me", bearer(token))).status).toBe(401);
  });

  it("API-MOB-7 change-password: wrong current -> 400, too short -> 400, success lets the new password log in", async () => {
    const s = await makeStudent({ class: classId, section: "A" });
    const { r, password } = await loginFor(s.id, s.fatherPhone);
    const h = bearer(r.json.token);
    expect((await post("/api/mobile/change-password", { currentPassword: "nope", newPassword: "newpass1" }, h)).status).toBe(400);
    expect((await post("/api/mobile/change-password", { currentPassword: password, newPassword: "ab" }, h)).status).toBe(400);
    expect((await post("/api/mobile/change-password", { currentPassword: password, newPassword: "newpass1" }, h)).status).toBe(200);
    expect((await post("/api/mobile/login", { username: s.fatherPhone, password: "newpass1" })).status).toBe(200);
    expect((await post("/api/mobile/login", { username: s.fatherPhone, password })).status).toBe(401);
  });

  it("API-MOB-8 other app logins are ended when the password is changed (the one that changed it stays)", async () => {
    const s = await makeStudent({ class: classId, section: "A" });
    const { r, password } = await loginFor(s.id, s.fatherPhone);
    const token = r.json.token as string;
    const other = (await post("/api/mobile/login", { username: s.fatherPhone, password })).json.token as string;
    expect((await get("/api/mobile/me", bearer(other))).status).toBe(200);
    await post("/api/mobile/change-password", { currentPassword: password, newPassword: "newpass1" }, bearer(token));
    expect((await get("/api/mobile/me", bearer(other))).status).toBe(401);
    expect((await get("/api/mobile/me", bearer(token))).status).toBe(200);
  });
});

describe("API-MOB child data (scoped to the logged-in family)", () => {
  const endpoints = ["overview", "fees", "academics", "homework", "transport", "leaves", "messages"];

  it("API-MOB-10 every child endpoint works for the family's own child", async () => {
    for (const e of endpoints) {
      const r = await get(`/api/mobile/children/${famA.id}/${e}`, bearer(famA.token));
      expect(r.status, `${e}: ${r.text.slice(0, 120)}`).toBe(200);
    }
  });

  it("API-MOB-11 every child endpoint refuses another family's child (403) and no token (401)", async () => {
    for (const e of endpoints) {
      expect((await get(`/api/mobile/children/${famB.id}/${e}`, bearer(famA.token))).status, `${e} cross-family`).toBe(403);
      expect((await get(`/api/mobile/children/${famA.id}/${e}`)).status, `${e} no token`).toBe(401);
    }
  });

  it("API-MOB-12 fees: total uses the shared fee maths (hostel hidden for non-boarders, custom fees included), due = total - paid", async () => {
    const r = await get(`/api/mobile/children/${famA.id}/fees`, bearer(famA.token));
    expect(r.json.total).toBe(10000 + 300);                 // tuition + custom trip fee; hostel excluded (not a boarder)
    expect(r.json.paid).toBe(0);
    expect(r.json.due).toBe(10300);
    expect(r.json.breakdown.map((b: any) => b.label)).toEqual(expect.arrayContaining(["Tuition Fee", "Trip"]));
    expect(r.json.breakdown.map((b: any) => b.label)).not.toContain("Hostel Fee");
    await post("/api/super-admin/fee-collections", { studentId: famA.id, amount: 4000, receiptNo: uniq("RCPM"), school: "CUITA School" });
    const after = await get(`/api/mobile/children/${famA.id}/fees`, bearer(famA.token));
    expect(after.json).toMatchObject({ paid: 4000, due: 6300 });
  });

  it("API-MOB-13 academics: exam marks with totals, and attendance counts", async () => {
    await post("/api/super-admin/exam-marks", { studentId: famA.id, examType: "SA-1", classId, section: "A", academicYear: "2031-32",
      subjectMarks: [{ subject: "English", maxOral: 10, maxWritten: 30, obtainedOral: 9, obtainedWritten: 25 }, { subject: "Maths", maxMarks: 40, obtainedMarks: 30 }] });
    await post("/api/super-admin/attendance", { classId, section: "A", date: "2031-02-02", entries: [{ studentId: famA.id, status: "Present" }] });
    await post("/api/super-admin/attendance", { classId, section: "A", date: "2031-02-03", entries: [{ studentId: famA.id, status: "Absent" }] });
    // saved marks are NOT visible to the parent until "Send marks to Parent"
    const before = await get(`/api/mobile/children/${famA.id}/academics`, bearer(famA.token));
    expect(before.json.exams.some((e: any) => e.examType === "SA-1")).toBe(false);
    expect((await post("/api/super-admin/exam-marks/send", { classId, section: "A", examType: "SA-1", academicYear: "2031-32" })).json.sent).toBe(1);
    const r = await get(`/api/mobile/children/${famA.id}/academics`, bearer(famA.token));
    expect(r.status).toBe(200);
    const exam = r.json.exams.find((e: any) => e.examType === "SA-1");
    expect(exam.subjects.find((s: any) => s.subject === "English")).toMatchObject({ maxMarks: 40, obtainedMarks: 34 });
    expect(JSON.stringify(r.json)).toMatch(/50|0\.5/);   // 1 present of 2 days
  });

  it("API-MOB-14 academics shows the oral/written split to the app", async () => {
    const r = await get(`/api/mobile/children/${famA.id}/academics`, bearer(famA.token));
    const exam = r.json.exams.find((e: any) => e.examType === "SA-1");
    expect(exam.subjects.find((s: any) => s.subject === "English")).toHaveProperty("obtainedOral");
  });

  it("API-MOB-15 transport: 'none' for a child without transport", async () => {
    const r = await get(`/api/mobile/children/${famA.id}/transport`, bearer(famA.token));
    expect(JSON.stringify(r.json)).toMatch(/none/);
  });

  it("API-MOB-16 leave: apply -> list -> withdraw while Pending; reason is trimmed to 500 chars", async () => {
    const date = "2031-08-08";
    const create = await post(`/api/mobile/children/${famA.id}/leaves`, { date, reason: "x".repeat(900) }, bearer(famA.token));
    expect(create.status).toBeLessThan(300);
    const list = await get(`/api/mobile/children/${famA.id}/leaves`, bearer(famA.token));
    const leaf = (list.json.leaves ?? list.json).find((l: any) => String(l.fromDate ?? l.from_date ?? l.date).startsWith(date));
    expect(leaf).toBeTruthy();
    expect(String(leaf.reason).length).toBeLessThanOrEqual(500);
    const id = leaf.id;
    // another family cannot withdraw it
    expect((await del(`/api/mobile/leaves/${id}`, undefined)).status).toBe(401);
    const wrong = await api("DELETE", `/api/mobile/leaves/${id}`, undefined, bearer(famB.token));
    expect(wrong.status).toBe(403);
    expect((await api("DELETE", `/api/mobile/leaves/${id}`, undefined, bearer(famA.token))).status).toBeLessThan(300);
    expect(count("leave_applications", "id = ?", id)).toBe(0);
  });

  it("API-MOB-17 a leave that has been approved cannot be withdrawn (400)", async () => {
    const create = await post(`/api/mobile/children/${famA.id}/leaves`, { date: "2031-08-09", reason: "fever" }, bearer(famA.token));
    expect(create.status).toBeLessThan(300);
    const row = one("SELECT id FROM leave_applications WHERE applicant_id = ? ORDER BY id DESC LIMIT 1", famA.id);
    await (await import("../helpers/api")).put(`/api/super-admin/leaves/${row.id}`, { status: "Approved", reviewedBy: "T", remarks: "ok" });
    const r = await api("DELETE", `/api/mobile/leaves/${row.id}`, undefined, bearer(famA.token));
    expect(r.status).toBe(400);
  });

  it("API-MOB-18 leave needs a valid date and reason", async () => {
    expect((await post(`/api/mobile/children/${famA.id}/leaves`, { date: "not-a-date", reason: "x" }, bearer(famA.token))).status).toBe(400);
    expect((await post(`/api/mobile/children/${famA.id}/leaves`, { date: "2031-08-10", reason: "" }, bearer(famA.token))).status).toBe(400);
  });

  it("API-MOB-20 leave: half day (Session 2) is stored and listed; an unknown session is refused; no session = full day", async () => {
    const half = await post(`/api/mobile/children/${famA.id}/leaves`, { date: "2031-08-12", reason: "doctor", session: "Session 2" }, bearer(famA.token));
    expect(half.status, half.text).toBeLessThan(300);
    expect(one("SELECT leave_session, total_days FROM leave_applications WHERE id = ?", half.json.id)).toEqual({ leave_session: "Session 2", total_days: 0.5 });
    const list = await get(`/api/mobile/children/${famA.id}/leaves`, bearer(famA.token));
    expect(list.json.leaves.find((l: any) => l.id === half.json.id)).toMatchObject({ session: "Session 2", totalDays: 0.5 });
    expect((await post(`/api/mobile/children/${famA.id}/leaves`, { date: "2031-08-13", reason: "x", session: "Night" }, bearer(famA.token))).status).toBe(400);
    const full = await post(`/api/mobile/children/${famA.id}/leaves`, { date: "2031-08-14", reason: "fever" }, bearer(famA.token));
    expect(one("SELECT leave_session, total_days FROM leave_applications WHERE id = ?", full.json.id)).toEqual({ leave_session: "Full Day", total_days: 1 });
  });

  it("API-MOB-19 message to the class teacher: stored, listed, truncated at 500 chars; the teacher can reply", async () => {
    const r = await post(`/api/mobile/children/${famA.id}/messages`, { subject: "Homework", message: "m".repeat(700) }, bearer(famA.token));
    expect(r.status).toBeLessThan(300);
    const list = await get(`/api/mobile/children/${famA.id}/messages`, bearer(famA.token));
    const msgs = list.json.messages ?? list.json;
    expect(msgs.length).toBeGreaterThanOrEqual(1);
    expect(String(msgs[0].message).length).toBeLessThanOrEqual(500);
    const inbox = await get(`/api/teacher/messages?teacherId=${teacherId}`);
    expect(inbox.status).toBe(200);
    expect(JSON.stringify(inbox.json)).toContain("Homework");
  });

  it("API-MOB-20 events and school info are readable (events needs a token, school does not)", async () => {
    expect((await get("/api/mobile/events", bearer(famA.token))).status).toBe(200);
    expect((await get("/api/mobile/events")).status).toBe(401);
    expect((await get("/api/mobile/school")).status).toBe(200);
  });

  it("API-MOB-21 homework: date filter returns that day's homework for the child's class", async () => {
    const t = teacherId;
    const save = await post("/api/teacher/homework", { teacherId: t, date: "2031-09-09", classId, section: "A", subject: "English", content: "Read page 5" });
    expect(save.status).toBeLessThan(300);
    const r = await get(`/api/mobile/children/${famA.id}/homework?date=2031-09-09`, bearer(famA.token));
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).toContain("Read page 5");
    const none = await get(`/api/mobile/children/${famA.id}/homework?date=2031-09-10`, bearer(famA.token));
    expect(JSON.stringify(none.json)).not.toContain("Read page 5");
  });
});

describe("API-CFG the school's values for the phone app", () => {
  it("API-CFG-1 GET /api/mobile/config gives the school profile, year rule, grading, fee heads, classes and limits without a login", async () => {
    const r = await get("/api/mobile/config");
    expect(r.status).toBe(200);
    const j = r.json;
    expect(j.school.shortName).toBeTruthy();
    expect(j.academicYear.startMonth).toBe(4);
    expect(j.academicYear.current).toMatch(/^\d{4}-\d{2}$/);
    expect(j.grading.subject[0]).toEqual({ min: 90, grade: "A+" });
    expect(j.feeHeads.length).toBeGreaterThanOrEqual(14);
    expect(j.rules.attendanceMinPercent).toBe(75);
    expect(j.limits.phoneDigits).toBe(10);
    expect(JSON.stringify(j)).not.toMatch(/secret|private_key|bcrypt|token/i);   // nothing private
  });
});
