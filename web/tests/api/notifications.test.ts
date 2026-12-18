import { academicYearLabel } from "../../src/config/school.config";
// NOTIF: notifications for parents (attendance, marks, events, fee payments, leave answers, teacher replies, homework):
// created on the server when the school side saves something, listed in the app (bell), registered per phone for push.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { get, post, put, del, bearer, api, anon } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, count, db } from "../helpers/db";
import { buildFcmMessage, pushConfigured } from "../../src/lib/push";
import { mint, teacherSession, parentSession, cookieHeader } from "../helpers/session";

let classId = "";
let teacherId = 0;
let famA: { id: number; name: string; phone: string; token: string };
let famB: { id: number; name: string; phone: string; token: string };

async function loginFor(studentId: number, phone: string) {
  const gen = await post(`/api/super-admin/students/${studentId}/password`);
  const r = await post("/api/mobile/login", { username: phone, password: gen.json.password });
  return r.json.token as string;
}
const list = async (f: { token: string }) => (await get("/api/mobile/notifications", bearer(f.token))).json;
const ofType = async (f: { token: string }, type: string) => (await list(f)).notifications.filter((n: any) => n.type === type);

beforeAll(async () => {
  const c = await post("/api/super-admin/classes", { name: uniq("NotifClass").replace(/_/g, " "), sections: ["A"] });
  classId = c.json.id;
  teacherId = (await makeTeacher({ classes: [classId], classTeacherFor: [{ classId, section: "A" }] })).id;
  const a = await makeStudent({ class: classId, section: "A", tuitionFee: 20000 });
  const b = await makeStudent({ class: classId, section: "A", tuitionFee: 20000 });
  famA = { id: a.id, name: a.name, phone: a.fatherPhone, token: await loginFor(a.id, a.fatherPhone) };
  famB = { id: b.id, name: b.name, phone: b.fatherPhone, token: await loginFor(b.id, b.fatherPhone) };
});
afterAll(async () => {
  cleanupTestData();
  db().prepare("DELETE FROM notifications WHERE phone IN (?, ?)").run(famA.phone, famB.phone);
  await del("/api/super-admin/classes", { id: classId });
});

describe("API-NOT devices and the notification list need a parent login", () => {
  it("API-NOT-1 every notification route refuses a request without a valid token", async () => {
    for (const [m, p] of [["GET", "/api/mobile/notifications"], ["POST", "/api/mobile/notifications/read"], ["POST", "/api/mobile/devices"], ["DELETE", "/api/mobile/devices"]] as const) {
      expect((await api(m, p, m === "GET" ? undefined : {}, anon)).status, `${m} ${p}`).toBe(401);
      expect((await api(m, p, m === "GET" ? undefined : {}, bearer("0".repeat(64)))).status, `${m} ${p} with a made-up token`).toBe(401);
    }
  });

  it("API-NOT-2 a phone's push token is registered, moved to the next parent who logs in on it, and removed at logout", async () => {
    const token = "tok_" + uniq("dev").replace(/_/g, "x").padEnd(40, "x");
    expect((await post("/api/mobile/devices", { token: "short" }, bearer(famA.token))).status).toBe(400);
    expect((await post("/api/mobile/devices", { token, platform: "android" }, bearer(famA.token))).status).toBe(200);
    expect(one("SELECT phone FROM device_tokens WHERE token = ?", token)?.phone).toBe(famA.phone);
    // the same phone, another parent logs in: the token now belongs to that parent only
    expect((await post("/api/mobile/devices", { token }, bearer(famB.token))).status).toBe(200);
    expect(count("device_tokens", "token = ?", token)).toBe(1);
    expect(one("SELECT phone FROM device_tokens WHERE token = ?", token)?.phone).toBe(famB.phone);
    // a parent cannot remove somebody else's token
    expect((await api("DELETE", "/api/mobile/devices", { token }, bearer(famA.token))).status).toBe(200);
    expect(count("device_tokens", "token = ?", token)).toBe(1);
    expect((await api("DELETE", "/api/mobile/devices", { token }, bearer(famB.token))).status).toBe(200);
    expect(count("device_tokens", "token = ?", token)).toBe(0);
  });
});

describe("API-NOT notifications are created when the school side saves something", () => {
  it("API-NOT-3 attendance: the parent of each child on the sheet is told, other families are not", async () => {
    const date = "2034-02-02";
    const r = await post("/api/super-admin/attendance", { classId, section: "A", date, entries: [{ studentId: famA.id, status: "Absent" }] });
    expect(r.status).toBe(200);
    const mine = await ofType(famA, "attendance");
    expect(mine).toHaveLength(1);
    expect(mine[0].body).toContain(famA.name);
    expect(mine[0].body).toContain("Absent");
    expect(mine[0].body).toContain(date);
    expect(await ofType(famB, "attendance")).toHaveLength(0);
    expect((await list(famA)).unreadCount).toBeGreaterThanOrEqual(1);
  });

  it("API-NOT-4 marks: saving notifies nobody; Send marks to Parent notifies once, and later only the students whose marks changed", async () => {
    const send = () => post("/api/super-admin/exam-marks/send", { classId, section: "A", examType: "FA-1", academicYear: academicYearLabel() });
    const mk = (id: number, obtained: number) => post("/api/super-admin/exam-marks", { studentId: id, examType: "FA-1", classId, section: "A", subjectMarks: [{ subject: "English", maxMarks: 15, obtainedMarks: obtained }] });
    expect((await mk(famA.id, 12)).status).toBe(200);
    expect((await mk(famA.id, 13)).status).toBe(200);
    expect((await mk(famB.id, 9)).status).toBe(200);
    expect(await ofType(famA, "marks")).toHaveLength(0);                    // saved, not sent
    expect(await ofType(famB, "marks")).toHaveLength(0);
    expect((await send()).json.sent).toBe(2);
    const n = await ofType(famA, "marks");
    expect(n).toHaveLength(1);
    expect(n[0].body).toContain("FA-1");
    expect(await ofType(famB, "marks")).toHaveLength(1);
    expect((await send()).json.sent).toBe(0);                               // nothing changed: nobody is notified again
    expect((await mk(famA.id, 13)).status).toBe(200);                       // the same marks again is not an edit
    expect((await send()).json.sent).toBe(0);
    // edit only famB, then send: only famB's parent is notified again
    db().prepare("DELETE FROM notifications WHERE phone IN (?, ?)").run(famA.phone, famB.phone);
    expect((await mk(famB.id, 11)).status).toBe(200);
    expect((await send()).json.sent).toBe(1);
    expect(await ofType(famA, "marks")).toHaveLength(0);
    expect(await ofType(famB, "marks")).toHaveLength(1);
  });

  it("API-NOT-5 a new event is announced to every parent", async () => {
    const title = uniq("Fest");
    expect((await post("/api/super-admin/events", { title, eventDate: "2034-03-03", venue: "Hall" })).status).toBe(200);
    for (const f of [famA, famB]) {
      const n = (await ofType(f, "event")).filter((x: any) => x.body.includes(title));
      expect(n, f.phone).toHaveLength(1);
    }
  });

  it("API-NOT-6 a fee payment notifies only that child's parent", async () => {
    const r = await post("/api/super-admin/fee-collections", { studentId: famA.id, studentName: famA.name, class: classId, section: "A", school: "CUITA School", amount: 700, receiptNo: uniq("NRC"), fbTuitionFee: 700, paymentMode: "Cash", collectedBy: "Tester" });
    expect(r.status).toBe(200);
    const n = await ofType(famA, "fee");
    expect(n).toHaveLength(1);
    expect(n[0].body).toContain("700");
    expect(await ofType(famB, "fee")).toHaveLength(0);
  });

  it("API-NOT-7 a leave answer and the teacher's reply to a remark reach the parent", async () => {
    // the parent applies for a leave and writes a remark through the app
    const leave = await post(`/api/mobile/children/${famA.id}/leaves`, { date: "2034-04-04", reason: "ZZ_TEST function" }, bearer(famA.token));
    expect(leave.status).toBe(200);
    expect((await put(`/api/super-admin/leaves/${leave.json.id}`, { status: "Approved", reviewedBy: "Tester", remarks: "ok" })).status).toBe(200);
    const ln = await ofType(famA, "leave");
    expect(ln).toHaveLength(1);
    expect(ln[0].title).toMatch(/approved/i);

    const msg = await post(`/api/mobile/children/${famA.id}/messages`, { subject: "Homework doubt", message: "Please explain page 4" }, bearer(famA.token));
    expect(msg.status).toBeLessThan(300);
    // the class teacher answers (logged in as that teacher)
    const t = one<{ name: string; teacher_id: string }>("SELECT name, teacher_id FROM teachers WHERE id = ?", teacherId)!;
    const cookie = cookieHeader(await mint(teacherSession({ id: teacherId, name: t.name, teacherId: t.teacher_id })));
    expect((await api("PATCH", `/api/teacher/messages/${msg.json.id}`, { reply: "Sure, tomorrow", repliedBy: "x" }, { cookie })).status).toBe(200);
    const rn = await ofType(famA, "reply");
    expect(rn).toHaveLength(1);
    expect(rn[0].body).toContain("Homework doubt");
    expect(await ofType(famB, "reply")).toHaveLength(0);
  });

  it("API-NOT-7b the class teacher writes a remark about their own student: both parents see it and are notified, the parent answers once, nobody else can", async () => {
    const t = one<{ name: string; teacher_id: string }>("SELECT name, teacher_id FROM teachers WHERE id = ?", teacherId)!;
    const tch = { cookie: cookieHeader(await mint(teacherSession({ id: teacherId, name: t.name, teacherId: t.teacher_id }))) };
    const parentA = { cookie: cookieHeader(await mint(parentSession(famA.phone))) };
    const parentB = { cookie: cookieHeader(await mint(parentSession(famB.phone))) };
    // the teacher's picker only lists their own homeroom students
    const inbox = await get("/api/teacher/messages", tch);
    expect(inbox.json.students.map((s: any) => s.id).sort()).toEqual([famA.id, famB.id].sort());
    const other = await makeStudent({ class: "1", section: "B" });                        // a student of a class this teacher is not class teacher of
    expect((await post("/api/teacher/messages", { studentId: other.id, subject: "x", message: "y" }, tch)).status).toBe(403);
    expect((await post("/api/teacher/messages", { studentId: famA.id, subject: "", message: "y" }, tch)).status).toBe(400);
    expect((await post("/api/teacher/messages", { studentId: famA.id, subject: "Talking in class", message: "Please speak to him" }, parentA)).status).toBe(403);
    const made = await post("/api/teacher/messages", { studentId: famA.id, subject: "Talking in class", message: "Please speak to him" }, tch);
    expect(made.status).toBe(200);
    expect(one("SELECT sender, teacher_name, status FROM parent_messages WHERE id = ?", made.json.id)).toMatchObject({ sender: "teacher", teacher_name: t.name, status: "pending" });
    // the parent is notified; another family is not
    const rn = await ofType(famA, "remark");
    expect(rn).toHaveLength(1);
    expect(rn[0].body).toContain("Talking in class");
    expect(await ofType(famB, "remark")).toHaveLength(0);
    // it shows in the parent's list (web and app); another family cannot see it
    const web = (await get(`/api/parent/messages?studentId=${famA.id}`, parentA)).json.messages.find((m: any) => m.id === made.json.id);
    expect(web).toMatchObject({ sender: "teacher", subject: "Talking in class" });
    const app = (await get(`/api/mobile/children/${famA.id}/messages`, bearer(famA.token))).json.messages.find((m: any) => m.id === made.json.id);
    expect(app).toMatchObject({ sender: "teacher", teacher_name: t.name, parent_response: null });
    expect((await get(`/api/parent/messages?studentId=${famA.id}`, parentB)).status).toBe(403);
    expect((await api("PATCH", `/api/parent/messages/${made.json.id}`, { response: "hi" }, parentB)).status).toBe(403);
    expect((await api("PATCH", `/api/mobile/children/${famB.id}/messages/${made.json.id}`, { response: "hi" }, bearer(famB.token))).status).toBe(404);
    // the teacher cannot reply to their own message; the parent answers once
    expect((await api("PATCH", `/api/teacher/messages/${made.json.id}`, { reply: "x", repliedBy: "x" }, tch)).status).toBe(400);
    expect((await api("PATCH", `/api/parent/messages/${made.json.id}`, { response: "  " }, parentA)).status).toBe(400);
    expect((await api("PATCH", `/api/parent/messages/${made.json.id}`, { response: "I will talk to him" }, parentA)).status).toBe(200);
    expect((await api("PATCH", `/api/parent/messages/${made.json.id}`, { response: "again" }, parentA)).status).toBe(409);
    expect((await api("PATCH", `/api/mobile/children/${famA.id}/messages/${made.json.id}`, { response: "again" }, bearer(famA.token))).status).toBe(409);
    const after = (await get("/api/teacher/messages", tch)).json.messages.find((m: any) => m.id === made.json.id);
    expect(after).toMatchObject({ status: "responded", parent_response: "I will talk to him", sender: "teacher" });
    // a parent cannot "respond" to a message that a parent wrote
    const own = await post(`/api/mobile/children/${famA.id}/messages`, { subject: "Mine", message: "hello" }, bearer(famA.token));
    expect((await api("PATCH", `/api/parent/messages/${own.json.id}`, { response: "x" }, parentA)).status).toBe(400);
    // the answer from the app works for a second remark
    const second = await post("/api/teacher/messages", { studentId: famA.id, subject: "Homework not done", message: "Third time this week" }, tch);
    expect((await api("PATCH", `/api/mobile/children/${famA.id}/messages/${second.json.id}`, { response: "Noted, sorry" }, bearer(famA.token))).status).toBe(200);
    expect(one("SELECT status, parent_response FROM parent_messages WHERE id = ?", second.json.id)).toMatchObject({ status: "responded", parent_response: "Noted, sorry" });
  });

  it("API-NOT-8 homework is announced to the parents of that class and section", async () => {
    const r = await post("/api/teacher/homework", { teacherId, date: "2034-05-05", classId, section: "A", subject: "English", content: "Read page 9" });
    expect(r.status).toBe(200);
    for (const f of [famA, famB]) expect((await ofType(f, "homework")).length, f.phone).toBeGreaterThanOrEqual(1);
  });
});

describe("API-NOT reading and marking notifications", () => {
  it("API-NOT-9 the list is newest first, only the parent's own, and mark-as-read lowers the unread count", async () => {
    const before = await list(famA);
    expect(before.notifications.length).toBeGreaterThan(3);
    const ids = before.notifications.map((n: any) => n.id);
    expect([...ids].sort((a: number, b: number) => b - a)).toEqual(ids);
    expect(before.unreadCount).toBeGreaterThan(0);
    const first = before.notifications[0];
    // one parent cannot mark another parent's notification
    await post("/api/mobile/notifications/read", { id: first.id }, bearer(famB.token));
    expect((await list(famA)).unreadCount).toBe(before.unreadCount);
    await post("/api/mobile/notifications/read", { id: first.id }, bearer(famA.token));
    expect((await list(famA)).unreadCount).toBe(before.unreadCount - 1);
    await post("/api/mobile/notifications/read", {}, bearer(famA.token));
    const after = await list(famA);
    expect(after.unreadCount).toBe(0);
    expect(after.notifications.every((n: any) => n.read)).toBe(true);
  });

  it("API-NOT-10 saving still works when push is not set up (no Firebase settings on the server)", async () => {
    expect(pushConfigured()).toBe(false);          // tests run with FCM_DISABLED=1: no real message is ever sent
    const r = await post("/api/super-admin/attendance", { classId, section: "A", date: "2034-06-06", entries: [{ studentId: famB.id, status: "Present" }] });
    expect(r.status).toBe(200);
  });
});

describe("API-NOT saving never freezes the server", () => {
  it("API-NOT-12 after saving attendance and marks (which also send notifications) every other request still answers at once", async () => {
    // Regression: notifications used to be sent while the transaction still held the database lock, so the save never
    // finished and every request after it hung (site and app "taking too long to respond").
    const t0 = Date.now();
    expect((await post("/api/super-admin/attendance", { classId, section: "A", date: "2034-07-07", entries: [{ studentId: famA.id, status: "Present" }, { studentId: famB.id, status: "Late" }] })).status).toBe(200);
    expect((await post("/api/super-admin/exam-marks", { studentId: famB.id, examType: "FA-2", classId, section: "A", subjectMarks: [{ subject: "English", maxMarks: 15, obtainedMarks: 9 }] })).status).toBe(200);
    for (const p of ["/api/super-admin/dashboard-stats", "/api/super-admin/classes", "/api/content/website-content"]) {
      const r = await get(p);
      expect(r.status, p).toBe(200);
    }
    expect(Date.now() - t0, "the saves and the requests after them took too long").toBeLessThan(15_000);
  }, 30_000);
});

describe("API-NOT the push message sent to Google", () => {
  it("API-NOT-11 the Firebase request carries the title, text, channel and the ids the app needs", () => {
    const m = buildFcmMessage("device-token", { title: "Attendance", body: "Asha was marked Absent", data: { type: "attendance", studentId: "5" } });
    expect(m.message.token).toBe("device-token");
    expect(m.message.notification).toEqual({ title: "Attendance", body: "Asha was marked Absent" });
    expect(m.message.data).toEqual({ type: "attendance", studentId: "5" });
    expect(m.message.android.priority).toBe("HIGH");
    expect(m.message.android.notification.channel_id).toBe("school_updates");
  });

  it("API-NOT-12 older Android (7.x, no channels) still gets a pop-up with sound; a phone that is off gets it within a day", () => {
    const m = buildFcmMessage("device-token", { title: "Fee reminder", body: "x" });
    expect(m.message.android.notification).toMatchObject({ notification_priority: "PRIORITY_HIGH", default_sound: true, default_vibrate_timings: true, visibility: "PUBLIC" });
    expect(m.message.android.ttl).toBe("86400s");
  });
});

describe("API-NOT the app's Notifications check", () => {
  // covers: GET /api/mobile/devices
  // covers: POST /api/mobile/devices/test
  // covers: GET /api/staff-devices
  // covers: POST /api/staff-devices/test
  it("API-NOT-13 the phone's Android version and model are kept; the check says whether this phone is registered", async () => {
    const token = "chk" + "x".repeat(40) + Date.now();
    expect((await post("/api/mobile/devices", { token, platform: "android", sdk: 24, model: "Redmi 5A" }, bearer(famA.token))).status).toBe(200);
    expect(one("SELECT sdk, model FROM device_tokens WHERE token = ?", token)).toEqual({ sdk: 24, model: "Redmi 5A" });
    expect((await get(`/api/mobile/devices?token=${token}`, bearer(famA.token))).json).toEqual({ registered: true });
    expect((await get(`/api/mobile/devices?token=${token}`, bearer(famB.token))).json).toEqual({ registered: false });   // another parent
    expect((await get(`/api/mobile/devices?token=${token}`)).status).toBe(401);
    await api("DELETE", "/api/mobile/devices", { token }, bearer(famA.token));
  });

  it("API-NOT-14 the test notification goes only to the caller's own phones; no registered phone gives a clear message", async () => {
    db().prepare("DELETE FROM device_tokens WHERE phone = ?").run(famB.phone);
    const none = await post("/api/mobile/devices/test", {}, bearer(famB.token));
    expect(none.status).toBe(409);
    expect(none.json.error).toMatch(/not registered/);
    const token = "tst" + "y".repeat(40) + Date.now();
    await post("/api/mobile/devices", { token }, bearer(famB.token));
    const r = await post("/api/mobile/devices/test", {}, bearer(famB.token));
    // the test server has no Firebase key: then the answer says so; with one, it is sent (200)
    expect([200, 503]).toContain(r.status);
    expect((await post("/api/mobile/devices/test", {})).status).toBe(401);
    // a staff phone: same check under the staff login
    const t = await makeTeacher();
    const tc = { cookie: cookieHeader(await mint(teacherSession(t))) };
    const stoken = "stf" + "z".repeat(40) + Date.now();
    expect((await post("/api/staff-devices", { token: stoken, sdk: 26, model: "Vivo Y11" }, tc)).status).toBe(200);
    expect((await get(`/api/staff-devices?token=${stoken}`, tc)).json).toEqual({ registered: true });
    expect([200, 503]).toContain((await post("/api/staff-devices/test", {}, tc)).status);
    await api("DELETE", "/api/mobile/devices", { token }, bearer(famB.token));
    await api("DELETE", "/api/staff-devices", { token: stoken }, tc);
  });
});

describe("API-NOT clearing notifications", () => {
  it("API-NOT-13 clear one or all: only the parent's own, and a token is required", async () => {
    expect((await post("/api/mobile/notifications/clear", {}, anon)).status).toBe(401);
    // make sure both parents have something to clear
    await post("/api/super-admin/attendance", { classId, section: "A", date: "2034-08-08", entries: [{ studentId: famA.id, status: "Present" }, { studentId: famB.id, status: "Present" }] });
    const a0 = await list(famA), b0 = await list(famB);
    expect(a0.notifications.length).toBeGreaterThan(1);
    expect(b0.notifications.length).toBeGreaterThan(0);

    // one notification: another parent cannot remove it, the owner can
    const target = a0.notifications[0].id;
    await post("/api/mobile/notifications/clear", { id: target }, bearer(famB.token));
    expect((await list(famA)).notifications.map((n: any) => n.id)).toContain(target);
    expect((await post("/api/mobile/notifications/clear", { id: target }, bearer(famA.token))).status).toBe(200);
    const a1 = await list(famA);
    expect(a1.notifications.map((n: any) => n.id)).not.toContain(target);
    expect(a1.notifications.length).toBe(a0.notifications.length - 1);

    // all of one parent's notifications; the other parent keeps theirs
    expect((await post("/api/mobile/notifications/clear", {}, bearer(famB.token))).status).toBe(200);
    expect((await list(famB)).notifications).toHaveLength(0);
    expect((await list(famB)).unreadCount).toBe(0);
    expect((await list(famA)).notifications.length).toBe(a1.notifications.length);
  });
});
