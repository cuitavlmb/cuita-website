// SECURITY. The backend must only answer people who logged in through the app (signed httpOnly cookie, checked by
// src/proxy.ts), only for what their role may do, and only about their own data. None of these tests is a "known
// finding" any more: if one fails, a hole has opened again.
import { describe, it, expect, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { get, post, put, del, upload, api, anon, cookieOf, withCookie } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, phone, cleanupTestData, makeTimetable } from "../helpers/fixtures";
import { ROOT, BASE } from "../helpers/env";
import { one, db } from "../helpers/db";
import { mint, teacherSession, parentSession, accountantSession, contentSession, cookieHeader } from "../helpers/session";

afterAll(() => cleanupTestData());

const refused = (s: number) => s === 401 || s === 403;
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));

async function asTeacher() {
  const t = await makeTeacher({ classes: ["2"] });   // teaches class 2 but is not the class teacher of any section
  return { t, h: withCookie(await mint(teacherSession(t))) };
}
async function asParent(over: Record<string, unknown> = {}) {
  const s = await makeStudent({ class: "2", section: "A", ...over });
  return { s, h: withCookie(await mint(parentSession(s.fatherPhone))) };
}
const asAccountant = async () => withCookie(await mint(accountantSession(1)));
const asContent = async () => withCookie(await mint(contentSession));

describe("API-SEC no login, no access", () => {
  const writes: [string, string, () => unknown][] = [
    ["POST", "/api/super-admin/students", () => ({ name: uniq("SecStu"), class: "1", section: "A" })],
    ["POST", "/api/super-admin/teachers", () => ({ name: uniq("SecTch"), subjects: ["English"] })],
    ["POST", "/api/super-admin/staff", () => ({ name: uniq("SecStf"), role: "Cook" })],
    ["POST", "/api/super-admin/fee-collections", () => ({ studentId: 1, amount: 1, receiptNo: uniq("SEC") })],
    ["POST", "/api/super-admin/expenditures", () => ({ description: uniq("SecExp"), amount: 1 })],
    ["POST", "/api/super-admin/fee-structure", () => ({ class: "1", tuitionFee: 1 })],
    ["POST", "/api/super-admin/classes", () => ({ name: uniq("SecCls"), sections: ["A"] })],
    ["POST", "/api/super-admin/subjects", () => ({ classId: "1", subjectName: uniq("SecSub") })],
    ["POST", "/api/super-admin/attendance", () => ({ classId: "1", section: "A", date: "2031-01-01", entries: [] })],
    ["POST", "/api/super-admin/exam-marks", () => ({ studentId: 1, examType: "FA-1", classId: "1", section: "A", subjectMarks: [] })],
    ["POST", "/api/super-admin/exam-marks/send", () => ({ classId: "1", section: "A", examType: "FA-1" })],
    ["POST", "/api/super-admin/exam-timetables", () => ({ examName: "FA-1", classNum: "1", startDate: "2031-01-01", endDate: "2031-01-02", entries: [] })],
    ["POST", "/api/super-admin/system-settings", () => ({ key: "zz_sec", value: "1" })],
    ["POST", "/api/super-admin/routes", () => ({ routeNo: uniq("SEC") })],
    ["POST", "/api/super-admin/events", () => ({ title: uniq("SecEvt"), eventDate: "2031-01-01" })],
    ["POST", "/api/super-admin/leaves", () => ({ applicantId: 1, fromDate: "2031-01-01", toDate: "2031-01-01" })],
  ];
  it.each(writes)("API-SEC-1 %s %s needs a login (no credentials -> 401)", async (method, p, body) => {
    const r = await api(method, p, body(), anon);
    expect(r.status, `${method} ${p} answered ${r.status} without any credentials`).toBe(401);
  });

  it("API-SEC-2 reading all students, teachers, staff and fees needs a login", async () => {
    for (const p of ["/api/super-admin/students", "/api/super-admin/teachers", "/api/super-admin/staff", "/api/super-admin/fee-collections", "/api/super-admin/dashboard-stats", "/api/super-admin/expenditures", "/api/teacher/students?teacherId=1", "/api/parent/students?phone=9000000000", "/api/auth/me"]) {
      const r = await get(p, anon);
      expect(r.status, `${p} answered ${r.status} without credentials`).toBe(401);
    }
  });

  it("API-SEC-3 generating a password is possible for the super admin only", async () => {
    const s = await makeStudent();
    const t = await makeTeacher();
    const a = await post("/api/super-admin/staff", { name: uniq("SecAcct"), role: "Accountant", phone: phone() });
    const { h: th } = await asTeacher();
    const { h: ph } = await asParent();
    const acct = await asAccountant();
    for (const p of [`/api/super-admin/students/${s.id}/password`, `/api/super-admin/teachers/${t.id}/password`, `/api/super-admin/staff/${a.json.id}/password`]) {
      expect((await post(p, {}, anon)).status, `${p} anonymous`).toBe(401);
      // a parent's password may also be made by an accountant, and by a teacher for their own class only (see policy.ts)
      const officeMayDoIt = p.includes("/students/") || p.includes("/teachers/"); // the web lets the accountant do these two (teacher and parent logins)
      for (const [who, h] of [["teacher", th], ["parent", ph], ["accountant", acct]] as const) {
        if (officeMayDoIt && who === "accountant") continue;
        expect(refused((await post(p, {}, h)).status), `${p} as ${who}`).toBe(true);
      }
    }
  });

  it("API-SEC-4 a parent only ever gets their own children, whatever phone number or student id they send", async () => {
    const mine = await asParent();
    const other = await makeStudent({ class: "2", section: "A" });
    expect((await get(`/api/parent/students?phone=${mine.s.fatherPhone}`, anon)).status).toBe(401);
    const own = await get(`/api/parent/students?phone=${other.fatherPhone}`, mine.h);        // asks for somebody else's phone
    expect(own.status).toBe(200);
    expect(own.json.students.map((x: any) => x.id)).toEqual([mine.s.id]);
    expect((await get(`/api/parent/students?studentId=${other.id}`, mine.h)).status).toBe(403);
    expect((await get(`/api/parent/homework?studentId=${other.id}`, mine.h)).status).toBe(403);
    // the shared screens are narrowed too: attendance, marks and leave of another child
    expect((await get(`/api/super-admin/attendance?studentId=${other.id}`, mine.h)).status).toBe(403);
    expect((await get(`/api/super-admin/exam-marks?student_id=${other.id}`, mine.h)).status).toBe(403);
    expect((await get(`/api/super-admin/attendance`, mine.h)).status, "no studentId at all").toBe(403);
  });

  it("API-SEC-5 parent messages: only for the parent's own child; the teacher reply only by that class teacher", async () => {
    const mine = await asParent();
    const other = await makeStudent({ class: "2", section: "A" });
    expect((await get(`/api/parent/messages?studentId=${mine.s.id}`, anon)).status).toBe(401);
    expect((await get(`/api/parent/messages?studentId=${other.id}`, mine.h)).status).toBe(403);
    expect((await post("/api/parent/messages", { studentId: other.id, subject: "x", message: "x" }, mine.h)).status).toBe(403);
    const sent = await post("/api/parent/messages", { studentId: mine.s.id, parentPhone: "0000000000", subject: "Hello", message: "Hi teacher" }, mine.h);
    expect(sent.status).toBe(200);
    expect(one("SELECT parent_phone p FROM parent_messages WHERE id = ?", sent.json.id)?.p).toBe(mine.s.fatherPhone);   // the sender comes from the login, not from the request
    const stranger = await asTeacher();
    expect((await api("PATCH", `/api/teacher/messages/${sent.json.id}`, { reply: "x", repliedBy: "x" }, stranger.h)).status, "a teacher of another class cannot reply").toBe(403);
  });

  it("API-SEC-6 the website content editor needs the content manager or the super admin", async () => {
    const body = { action: "updateAboutSection", payload: { title: "Hacked", text: "Hacked" } };
    expect((await put("/api/content/website-content", body, anon)).status).toBe(401);
    expect((await put("/api/content/website-content", body, await asAccountant())).status).toBe(403);
    expect((await put("/api/content/website-content", body, (await asTeacher()).h)).status).toBe(403);
    expect((await put("/api/content/website-content", body, (await asParent()).h)).status).toBe(403);
    expect((await get("/api/content/website-content", anon)).status, "the public site can still read its content").toBe(200);
  });

  it("API-SEC-7 uploading to the website needs a login and accepts real images only", async () => {
    const html = new TextEncoder().encode("<script>alert(1)</script>");
    expect((await upload("/api/content/upload", "e.html", html, "text/html", "file", anon)).status).toBe(401);
    expect((await upload("/api/content/upload", "e.png", PNG, "image/png", "file", (await asParent()).h)).status).toBe(403);
    const disguised = await upload("/api/content/upload", "evil.png", html, "image/png");     // html with an image name and type
    expect(disguised.status).toBe(400);
    const svg = await upload("/api/content/upload", "evil.svg", new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), "image/svg+xml");
    expect(svg.status).toBe(400);
    const big = await upload("/api/content/upload", "big.png", new Uint8Array(6 * 1024 * 1024), "image/png");
    expect(big.status).toBe(413);
    const ok = await upload("/api/content/upload", "my photo.png", PNG, "image/png", "file", await asContent());
    expect(ok.status).toBe(200);
    const file = path.join(ROOT, "public", "images", "uploads", String(ok.json.url).split("/").pop()!);
    expect(path.basename(file)).toMatch(/^\d+-[0-9a-f]{8}\.png$/);          // the server picks the file name
    const served = await get(ok.json.url, anon);
    expect(served.headers.get("x-content-type-options")).toBe("nosniff");
    fs.rmSync(file, { force: true });
  });

  it("API-SEC-8 only the admin side can overwrite or delete a person's photo; the file must be a real picture", async () => {
    const id = uniq("SecPh");
    expect((await upload(`/api/people/photo/${id}`, "p.png", PNG, "image/png", "file", anon)).status).toBe(401);
    expect((await del(`/api/people/photo/${id}`, undefined, anon)).status).toBe(401);
    expect(refused((await upload(`/api/people/photo/${id}`, "p.png", PNG, "image/png", "file", (await asParent()).h)).status)).toBe(true);
    expect((await upload(`/api/people/photo/${id}`, "p.png", new TextEncoder().encode("<html>"), "image/png")).status).toBe(400);
    expect((await upload(`/api/people/photo/${id}`, "p.png", PNG, "image/png")).status).toBe(200);
    expect((await get(`/api/people/photo/${id}`, anon)).status, "photos stay viewable by the pages").toBe(200);
    expect((await del(`/api/people/photo/${id}`)).status).toBe(200);
  });

  it("API-SEC-9 a teacher only ever sees their own classes, whatever teacherId they send", async () => {
    const a = await asTeacher();
    const b = await makeTeacher({ classes: ["4"], classTeacherFor: [{ classId: "4", section: "A" }] });
    expect((await get("/api/super-admin/attendance", anon)).status).toBe(401);
    const asOther = await get(`/api/super-admin/attendance?teacherId=${b.id}&class=4`, a.h);   // tries to be another teacher
    expect(asOther.status).toBe(403);
    expect((await get(`/api/teacher/students?class=4`, a.h)).status).toBe(403);
    const bm = await post("/api/super-admin/exam-marks", { teacherId: b.id, studentId: 1, examType: "FA-1", classId: "4", section: "A", subjectMarks: [] }, a.h);
    expect(bm.status, "marks for a class that is not theirs").toBe(403);
  });
});

describe("API-SEC roles: each login only reaches what its role needs", () => {
  it("API-SEC-16 an accountant cannot change the school set-up", async () => {
    const acct = await asAccountant();
    for (const [m, p, b] of [
      ["POST", "/api/super-admin/classes", { name: uniq("X"), sections: ["A"] }],
      ["POST", "/api/super-admin/subjects", { classId: "1", subjectName: uniq("X") }],
      ["POST", "/api/super-admin/system-settings", { key: "zz", value: "1" }],
      ["POST", "/api/super-admin/exam-timetables", { examName: "FA-1", classNum: "1", startDate: "2031-01-01", endDate: "2031-01-02", entries: [] }],
    ] as const) {
      expect((await api(m, p, b, acct)).status, `${m} ${p} as accountant`).toBe(403);
    }
    expect((await get("/api/super-admin/students", acct)).status, "but money and student screens work").toBe(200);
    expect((await get("/api/super-admin/fee-collections", acct)).status).toBe(200);
  });

  it("API-SEC-17 teachers and parents cannot read money, staff, enquiries or other children's records", async () => {
    const t = await asTeacher(); const p = await asParent();
    for (const h of [t.h, p.h]) for (const url of ["/api/super-admin/fee-collections", "/api/super-admin/expenditures", "/api/super-admin/students", "/api/super-admin/staff", "/api/super-admin/enquiries", "/api/super-admin/teachers", "/api/super-admin/reports"]) {
      expect(refused((await get(url, h)).status), `${url}`).toBe(true);
    }
    const stats = await get("/api/super-admin/dashboard-stats", p.h);
    expect(stats.status).toBe(200);
    expect(stats.json.students).toEqual([]);
    expect(stats.json.staffs).toEqual([]);
    expect(stats.json.expenditures).toEqual([]);
    expect(stats.json.feeCollections.every((c: any) => c.student_id === p.s.id)).toBe(true);
  });

  it("API-SEC-18 leave requests: a parent sees and edits only their own child's; only staff approve", async () => {
    const mine = await asParent(); const other = await asParent();
    const l1 = await post("/api/super-admin/leaves", { applicantId: mine.s.id, applicantType: "Student", applicantName: "x", fromDate: "2033-01-01", toDate: "2033-01-01", reason: "r" }, mine.h);
    expect(l1.status).toBe(200);
    expect((await post("/api/super-admin/leaves", { applicantId: other.s.id, applicantType: "Student", applicantName: "x", fromDate: "2033-01-01", toDate: "2033-01-01" }, mine.h)).status).toBe(403);
    const list = await get("/api/super-admin/leaves", mine.h);
    expect(list.json.leaves.every((l: any) => l.applicant_id === mine.s.id)).toBe(true);
    expect((await put(`/api/super-admin/leaves/${l1.json.id}`, { status: "Approved" }, mine.h)).status, "a parent cannot approve").toBe(403);
    expect((await del(`/api/super-admin/leaves/${l1.json.id}`, undefined, other.h)).status, "another parent cannot delete").toBe(403);
    expect((await del(`/api/super-admin/leaves/${l1.json.id}`, undefined, mine.h)).status).toBe(200);
  });

  it("API-SEC-19 every portal login route sets a signed, httpOnly cookie and nothing else grants access", async () => {
    const s = await makeStudent(); const gen = await post(`/api/super-admin/students/${s.id}/password`);
    const login = await post("/api/parent/login", { username: s.fatherPhone, password: gen.json.password }, anon);
    const cookie = login.headers.get("set-cookie") || "";
    expect(cookie).toMatch(/^sid_parent=[\w-]+\.[\w-]+\.[\w-]+;/);
    expect(cookie.toLowerCase()).toContain("httponly");
    expect(cookie.toLowerCase()).toContain("samesite=lax");
    expect((await get("/api/auth/me", cookieOf(login))).json).toMatchObject({ role: "parent", phone: s.fatherPhone });
    // the old way (a flag the browser makes up) opens nothing
    expect((await get("/api/super-admin/students", { cookie: "superAdminLoggedIn=true; teacherUser={}" })).status).toBe(401);
  });
});

describe("API-SEC the login cookie itself", () => {
  const okToken = async () => mint({ role: "superadmin", sub: "superadmin", name: "x" });

  it("API-SEC-30 a tampered, forged, expired or unsigned cookie is refused", async () => {
    const good = await okToken();
    expect((await get("/api/super-admin/classes", withCookie(good))).status).toBe(200);
    const [h, p, s] = good.split(".");
    const tamperedPayload = Buffer.from(JSON.stringify({ role: "superadmin", sub: "x", name: "x", iatMs: Date.now() })).toString("base64url");
    for (const bad of [`${h}.${tamperedPayload}.${s}`, `${h}.${p}.${s.slice(0, -2)}xx`, "garbage", "", `${Buffer.from('{"alg":"none"}').toString("base64url")}.${p}.`]) {
      expect((await get("/api/super-admin/classes", { cookie: `sid=${bad}` })).status).toBe(401);
    }
    const expired = await mint({ role: "superadmin", sub: "superadmin", name: "x" }, Date.now() - 3600_000, Math.floor(Date.now() / 1000) - 60);
    expect((await get("/api/super-admin/classes", withCookie(expired))).status).toBe(401);
  });

  it("API-SEC-30b staff in the phone app stay logged in until logout / password reset; browsers keep 8 hours", async () => {
    const t = await makeTeacher();
    const gen = await post(`/api/super-admin/teachers/${t.id}/password`);
    const creds = { username: gen.json.username, password: gen.json.password };
    const life = (r: { headers: Headers }) => {
      const c = r.headers.get("set-cookie") || "";
      const tok = /^sid_\w+=([^;]+)/.exec(c)![1];
      const p = JSON.parse(Buffer.from(tok.split(".")[1], "base64url").toString());
      return { exp: p.exp - p.iat, maxAge: Number(/max-age=(\d+)/i.exec(c)![1]) };
    };
    const browser = await post("/api/teacher/login", creds, anon);
    expect(life(browser)).toEqual({ exp: 8 * 3600, maxAge: 8 * 3600 });
    const dart = await post("/api/teacher/login", creds, { ...anon, "user-agent": "Dart/3.5 (dart:io)" });
    expect(life(dart).exp, "any app build (Dart User-Agent)").toBeGreaterThan(365 * 86400);
    expect(life(dart).maxAge).toBeGreaterThan(365 * 86400);
    const header = await post("/api/teacher/login", creds, { ...anon, "x-client": "app" });
    expect(life(header).exp, "newer builds (X-Client header)").toBeGreaterThan(365 * 86400);
    expect((await get("/api/teacher/me", cookieOf(dart))).status).toBe(200);
    // a password reset still signs the long login out
    await post(`/api/super-admin/teachers/${t.id}/password`);
    expect((await get("/api/teacher/me", cookieOf(dart))).status, "reset ends the app login").toBe(401);
    // parents on the website are not given the long login
    const s = await makeStudent(); const pg = await post(`/api/super-admin/students/${s.id}/password`);
    const parent = await post("/api/parent/login", { username: s.fatherPhone, password: pg.json.password }, { ...anon, "x-client": "app" });
    expect(life(parent).exp).toBe(8 * 3600);
  });

  it("API-SEC-31 changing the password signs out every older login of that user", async () => {
    const t = await makeTeacher();
    const gen = await post(`/api/super-admin/teachers/${t.id}/password`);
    const l1 = await post("/api/teacher/login", { username: gen.json.username, password: gen.json.password }, anon);
    const l2 = await post("/api/teacher/login", { username: gen.json.username, password: gen.json.password }, anon);
    expect((await get("/api/teacher/me", cookieOf(l1))).status).toBe(200);
    const ch = await post("/api/teacher/change-password", { currentPassword: gen.json.password, newPassword: "NewPass#1" }, cookieOf(l1));
    expect(ch.status).toBe(200);
    expect((await get("/api/teacher/me", cookieOf(l2))).status, "the other browser is signed out").toBe(401);
    expect((await get("/api/teacher/me", cookieOf(ch))).status, "this browser stays signed in with a fresh cookie").toBe(200);
    // an admin reset also signs the teacher out
    const reset = await post(`/api/super-admin/teachers/${t.id}/password`);
    expect(reset.status).toBe(200);
    expect((await get("/api/teacher/me", cookieOf(ch))).status).toBe(401);
  });

  it("API-SEC-32 a write coming from another website is blocked (CSRF)", async () => {
    const r = await fetch(BASE + "/api/super-admin/events", {
      method: "POST", headers: { "content-type": "application/json", cookie: cookieHeader(await okToken()), origin: "https://evil.example" },
      body: JSON.stringify({ title: uniq("Csrf"), eventDate: "2031-01-01" }),
    });
    expect(r.status).toBe(403);
    const same = await fetch(BASE + "/api/super-admin/events", {
      method: "POST", headers: { "content-type": "application/json", cookie: cookieHeader(await okToken()), origin: BASE },
      body: JSON.stringify({ title: uniq("Same"), eventDate: "2031-01-01" }),
    });
    expect(same.status).toBe(200);
  });

  it("API-SEC-33 logout clears the cookie, and the super admin password is never in the page or the API", async () => {
    const out = await post("/api/auth/logout", {}, anon);
    expect(out.headers.get("set-cookie") || "").toMatch(/sid_[a-z]+=;.*(Max-Age=0|Expires=)/i);
    const login = await post("/api/super-admin/login", { username: "superadmin", password: "admin@2026" }, anon);
    expect(login.status).toBe(200);
    expect(login.json).toEqual({ ok: true });
    expect((await post("/api/super-admin/login", { username: "superadmin", password: "Admin@2026" }, anon)).status).toBe(401);
    expect((await post("/api/super-admin/login", { username: "root", password: "admin@2026" }, anon)).status).toBe(401);
    const src = fs.readFileSync(path.join(ROOT, "src", "app", "api", "super-admin", "login", "route.ts"), "utf8");
    expect(src).not.toMatch(/admin@2026/);
  });
});

describe("API-SEC logins, passwords and brute force", () => {
  it("API-SEC-10 repeated wrong passwords are rate-limited (429), for the web and the mobile login", async () => {
    for (const url of ["/api/parent/login", "/api/teacher/login", "/api/super-admin/admin-login", "/api/mobile/login", "/api/super-admin/login"]) {
      const user = uniq("brute").replace(/_/g, "");
      let limited = false;
      for (let i = 0; i < 15 && !limited; i++) {
        const r = await post(url, { username: user, password: `wrong${i}` }, anon);
        if (r.status === 429) limited = true;
      }
      expect(limited, `${url} never answered 429`).toBe(true);
    }
  });

  it("API-SEC-11 a wrong or missing super admin password never works", async () => {
    expect((await post("/api/super-admin/login", { username: "superadmin", password: "" }, anon)).status).toBeGreaterThanOrEqual(400);
    expect((await post("/api/super-admin/login", { username: "superadmin", password: "superadmin" }, anon)).status).toBe(401);
  });

  it("API-SEC-11b the shipped content manager login (content / cms@123) must not exist @finding @sev:major", async () => {
    const cm = await post("/api/content/login", { username: "content", password: "cms@123" }, anon);
    expect(cm.status, "content manager default password still works - change it before going live").toBe(401);
  });

  it("API-SEC-12 generated parent passwords have enough randomness", async () => {
    const s = await makeStudent();
    const gen = await post(`/api/super-admin/students/${s.id}/password`);
    expect(String(gen.json.password).split("@")[1].length).toBeGreaterThanOrEqual(10);
    const gen2 = await post(`/api/super-admin/students/${s.id}/password`);
    expect(gen2.json.password).not.toBe(gen.json.password);
  });

  it("API-SEC-13 teacher passwords have enough randomness", async () => {
    const t = await makeTeacher();
    const gen = await post(`/api/super-admin/teachers/${t.id}/password`);
    expect(String(gen.json.password).split("@")[1].length).toBeGreaterThanOrEqual(10);
  });

  it("API-SEC-14 login error messages do not reveal which part was wrong", async () => {
    const s = await makeStudent();
    await post(`/api/super-admin/students/${s.id}/password`);
    const unknownUser = await post("/api/parent/login", { username: "0000000002", password: "x" }, anon);
    const wrongPass = await post("/api/parent/login", { username: s.fatherPhone, password: "x" }, anon);
    expect(unknownUser.json.error).toBe(wrongPass.json.error);
  });

  it("API-SEC-15 a deactivated parent/teacher login cannot sign in", async () => {
    const s = await makeStudent();
    const gen = await post(`/api/super-admin/students/${s.id}/password`);
    db().prepare("UPDATE parent_logins SET is_active = 0 WHERE username = ?").run(s.fatherPhone);
    expect((await post("/api/parent/login", { username: s.fatherPhone, password: gen.json.password }, anon)).status).toBe(401);
    const t = await makeTeacher();
    const tg = await post(`/api/super-admin/teachers/${t.id}/password`);
    db().prepare("UPDATE teacher_logins SET is_active = 0 WHERE teacher_id = ?").run(t.id);
    expect((await post("/api/teacher/login", { username: tg.json.username, password: tg.json.password }, anon)).status).toBe(401);
  });
});

describe("API-SEC input handling", () => {
  it("API-SEC-20 SQL injection probes in query strings and bodies are treated as data (bound parameters)", async () => {
    const probes = ["' OR '1'='1", "1; DROP TABLE students; --", "\" OR \"\"=\"", "') UNION SELECT name FROM sqlite_master --"];
    for (const p of probes) {
      const enc = encodeURIComponent(p);
      for (const url of [`/api/super-admin/students?class=${enc}`, `/api/super-admin/students?school=${enc}&section=${enc}`, `/api/super-admin/attendance?class=${enc}&date=${enc}`,
        `/api/super-admin/exam-marks?class=${enc}`, `/api/super-admin/fee-collections?student_id=${enc}`, `/api/teacher/students?teacherId=${enc}`]) {
        const r = await get(url);
        expect(r.status, url).toBeLessThan(500);
        expect(r.text).not.toMatch(/sqlite_master|syntax error/i);
      }
    }
    expect(one<{ c: number }>("SELECT COUNT(*) c FROM students")!.c).toBeGreaterThan(0);
    const login = await post("/api/teacher/login", { username: "' OR 1=1 --", password: "x" }, anon);
    expect(login.status).toBe(401);
  });

  it("API-SEC-21 server errors do not leak raw SQL/database text to the browser", async () => {
    const reqs = [
      post("/api/super-admin/students", {}),
      put(`/api/super-admin/expenditures/999999`, { description: "x", amount: 1 }),
      post("/api/super-admin/schools", { name: uniq("Sch") }),
      del("/api/super-admin/students/999999"),
    ];
    for (const r of await Promise.all(reqs)) expect(r.text).not.toMatch(/constraint failed|SQLITE_|sqlite|expenditure_records|schools\./i);
    expect((await post("/api/super-admin/students", {})).status, "a missing name is the caller's mistake (4xx), not a crash").toBeLessThan(500);
  });

  it("API-SEC-22 uploaded SVG/HTML files cannot be stored or served in a way that runs scripts", async () => {
    const up = await upload("/api/content/upload", `${uniq("svg")}.svg`, new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), "image/svg+xml");
    expect(up.status).toBeGreaterThanOrEqual(400);
    // an SVG that is already on disk (from before this fix) is served as a download inside a sandbox
    const name = `${uniq("old")}.svg`;
    const f = path.join(ROOT, "public", "images", "uploads", name);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
    try {
      const g = await get(`/api/content/uploads/${name}`, anon);
      expect(g.headers.get("content-security-policy") || "").toContain("sandbox");
      expect(g.headers.get("content-disposition") || "").toContain("attachment");
    } finally { fs.rmSync(f, { force: true }); }
  });

  it("API-SEC-23 the CMS cannot be used to delete files outside the uploads folder (path traversal)", async () => {
    const canary = path.join(ROOT, "public", "images", "zz_test_canary.txt");
    fs.writeFileSync(canary, "canary");
    try {
      for (const evil of ["/api/content/uploads/../zz_test_canary.txt", "/api/content/uploads/..%2Fzz_test_canary.txt", "/images/uploads/../zz_test_canary.txt", "/images/uploads/..\\zz_test_canary.txt"]) {
        await put("/api/content/website-content", { action: "updateLogo", payload: { logo: evil } });
        await put("/api/content/website-content", { action: "updateLogo", payload: { logo: null } });   // deletes the previous value
        expect(fs.existsSync(canary), `${evil} deleted a file outside public/images/uploads`).toBe(true);
      }
    } finally { fs.rmSync(canary, { force: true }); }
  });

  it("API-SEC-24 request bodies that are not JSON return 4xx, not a crash", async () => {
    const r = await fetch(BASE + "/api/super-admin/students", { method: "POST", headers: { "content-type": "application/json", cookie: cookieHeader(await mint({ role: "superadmin", sub: "superadmin", name: "x" })) }, body: "{not json" });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
  });

  it("API-SEC-25 an oversized request body is refused", async () => {
    const r = await post("/api/super-admin/students", { name: "x".repeat(8 * 1024 * 1024), class: "1", section: "A", fatherPhone: phone() });
    expect(r.status).toBe(413);
  });

  it("API-SEC-26 the public enquiry form still works without a login (and nothing else of the admin area does)", async () => {
    const r = await post("/api/public/enquiries", { studentName: uniq("Enq"), parentName: "Parent", phone: phone() }, anon);
    expect(r.status).toBe(200);
    expect((await get("/api/super-admin/enquiries", anon)).status).toBe(401);
  });
});
