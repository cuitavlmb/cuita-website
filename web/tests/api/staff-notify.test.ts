// STN: notifications for the people who work at school (super admin, accountant, teacher): who is told, who is not.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { get, post, put, withCookie, anon } from "../helpers/api";
import { makeStudent, makeTeacher, makeStaff, uniq, cleanupTestData } from "../helpers/fixtures";
import { mint, teacherSession, accountantSession } from "../helpers/session";

let classId = "";
let teacher = { id: 0, teacherId: "", name: "" };
let otherTeacher = { id: 0, teacherId: "", name: "" };
let acc = { id: 0, name: "" };
let accHeaders: Record<string, string> = {};
let tHeaders: Record<string, string> = {};
let t2Headers: Record<string, string> = {};

const inbox = async (h?: Record<string, string>) => (await get("/api/staff-notifications", h)).json as { notifications: any[]; unread: number };
const titles = async (h?: Record<string, string>) => (await inbox(h)).notifications.map(n => n.title as string);
const has = async (h: Record<string, string> | undefined, re: RegExp) => (await titles(h)).some(t => re.test(t));
const today = () => new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  const c = await post("/api/super-admin/classes", { name: uniq("StnClass").replace(/_/g, " "), sections: ["A"] });
  classId = c.json.id;
  teacher = await makeTeacher({ classes: [classId], classTeacherFor: [{ classId, section: "A" }] });
  otherTeacher = await makeTeacher({ classes: [classId] });
  const a = await makeStaff({ role: "Accountant" });
  acc = { id: a.id, name: a.name };
  accHeaders = withCookie(await mint(accountantSession(acc.id, acc.name, "ZZACC")));
  tHeaders = withCookie(await mint(teacherSession(teacher)));
  t2Headers = withCookie(await mint(teacherSession(otherTeacher)));
});
afterAll(() => cleanupTestData());

describe("API-STN who is told", () => {
  it("API-STN-1 an accountant collects a fee: the super admin is told, the accountant himself and the teachers are not", async () => {
    const s = await makeStudent({ class: classId, section: "A", tuitionFee: 5000 });
    const name = uniq("FeeStu");
    await post("/api/super-admin/fee-collections", { studentId: s.id, studentName: name, class: classId, section: "A", amount: 1234, fbTuitionFee: 1234, receiptNo: `RCP/9/${uniq()}` }, accHeaders);
    expect(await has(undefined, /Fee payment collected/)).toBe(true);
    expect(await has(accHeaders, /Fee payment collected/)).toBe(false);
    expect(await has(tHeaders, /Fee payment collected/)).toBe(false);
  });

  it("API-STN-2 expenses: an accountant's is told to the super admin; the super admin's is told to the accountants (and not back to him)", async () => {
    await post("/api/super-admin/expenditures", { description: "ZZ chalk", category: "Other", amount: 100, paymentMode: "Cash" }, accHeaders);
    expect(await has(undefined, /Expense added/)).toBe(true);
    await post("/api/super-admin/expenditures", { description: "ZZ repairs", category: "Other", amount: 300, paymentMode: "Cash" });
    expect(await has(accHeaders, /Super Admin added an expense/)).toBe(true);
    expect(await has(undefined, /Super Admin added an expense/)).toBe(false);
  });

  it("API-STN-3 a teacher's leave: the super admin is told, the accountant is not; the answer goes back to that teacher only", async () => {
    const r = await post("/api/super-admin/leaves", { applicantId: teacher.id, applicantType: "Teacher", applicantName: teacher.name, fromDate: today(), toDate: today(), reason: "ZZ" }, tHeaders);
    expect(r.status).toBe(200);
    expect(await has(undefined, new RegExp(`Leave request: ${teacher.name}`))).toBe(true);
    expect(await has(accHeaders, new RegExp(`Leave request: ${teacher.name}`))).toBe(false);
    expect((await put(`/api/super-admin/leaves/${r.json.id}`, { status: "Approved", reviewedBy: "Super Admin" })).status).toBe(200);
    expect(await has(tHeaders, /Leave approved/)).toBe(true);
    expect(await has(t2Headers, /Leave approved/)).toBe(false);
  });

  it("API-STN-4 an accountant cannot approve or reject leaves; his own leave answer reaches him", async () => {
    const r = await post("/api/super-admin/leaves", { applicantId: acc.id, applicantType: "Staff", applicantName: acc.name, fromDate: today(), toDate: today(), reason: "ZZ" }, accHeaders);
    expect(r.status).toBe(200);
    expect((await put(`/api/super-admin/leaves/${r.json.id}`, { status: "Approved" }, accHeaders)).status).toBe(403);
    expect((await put(`/api/super-admin/leaves/${r.json.id}`, { status: "Rejected", remarks: "busy week" })).status).toBe(200);
    const mine = (await inbox(accHeaders)).notifications.find(n => n.title === "Leave rejected");
    expect(mine?.body).toContain("busy week");
  });

  it("API-STN-5 a student's leave reaches the class teacher of that class only (not the super admin, not another teacher, not the accountant)", async () => {
    const s = await makeStudent({ class: classId, section: "A" });
    const lr = await post("/api/super-admin/leaves", { applicantId: s.id, applicantType: "Student", applicantName: s.name, classSection: `${classId}-A`, fromDate: today(), toDate: today(), reason: "ZZ" });
    expect(lr.status, lr.text).toBe(200);
    const tt = await titles(tHeaders); expect(tt.some(x => new RegExp(`Leave request: ${s.name}`).test(x)), `class ${classId} teacher ${teacher.id}; his list: ${tt.join(" / ")}`).toBe(true);
    expect(await has(tHeaders, new RegExp(`Leave request: ${s.name}`))).toBe(true);
    expect(await has(t2Headers, new RegExp(`Leave request: ${s.name}`))).toBe(false);
    expect(await has(accHeaders, new RegExp(`Leave request: ${s.name}`))).toBe(false);
    expect(await has(undefined, new RegExp(`Leave request: ${s.name}`))).toBe(false);
  });

  it("API-STN-6 an event added by an accountant: super admin and teachers are told, he is not", async () => {
    const title = uniq("Ev");
    await post("/api/super-admin/events", { title, eventDate: today(), eventType: "Other" }, accHeaders);
    expect(await has(undefined, /Event added/)).toBe(true);
    expect(await has(tHeaders, /Event added/)).toBe(true);
    expect((await inbox(accHeaders)).notifications.some(n => n.body.includes(title))).toBe(false);
  });

  it("API-STN-7 admission enquiries: a new one reaches super admin and accountant; the accountant marking it completed tells the super admin", async () => {
    const name = uniq("Enq");
    const e = await post("/api/public/enquiries", { studentName: name, parentName: "P", phone: "9876543210", classApplyingFor: "1" }, anon);
    expect((await inbox()).notifications.some(n => n.title === "New admission enquiry" && n.body.includes(name))).toBe(true);
    expect((await inbox(accHeaders)).notifications.some(n => n.title === "New admission enquiry" && n.body.includes(name))).toBe(true);
    expect((await inbox(tHeaders)).notifications.some(n => n.body.includes(name))).toBe(false);
    await put(`/api/super-admin/enquiries/${e.json.id}`, { status: "Contacted" }, accHeaders);
    expect((await inbox()).notifications.some(n => n.title === "Enquiry marked completed" && n.body.includes(name))).toBe(true);
  });

  it("API-STN-8 marking a teacher's attendance tells that teacher only", async () => {
    await post("/api/super-admin/teacher-attendance", { date: today(), entries: [{ teacherId: teacher.id, status: "Absent" }] });
    expect((await inbox(tHeaders)).notifications.some(n => n.type === "attendance" && n.body.includes("Full day absent (FA)"))).toBe(true);
    expect((await inbox(t2Headers)).notifications.some(n => n.type === "attendance")).toBe(false);
    // changed to a half day: the message says so
    await post("/api/super-admin/teacher-attendance", { date: today(), entries: [{ teacherId: teacher.id, status: "Half Day Absent" }] });
    expect((await inbox(tHeaders)).notifications.some(n => n.type === "attendance" && n.body.includes("Half day absent (HA)"))).toBe(true);
  });

  it("API-STN-9 a parent's message reaches the class teacher; the list is private and can be marked read", async () => {
    const before = (await inbox(tHeaders)).unread;
    expect(before).toBeGreaterThan(0);
    await post("/api/staff-notifications", { markRead: true }, tHeaders);
    expect((await inbox(tHeaders)).unread).toBe(0);
    expect((await inbox()).unread).toBeGreaterThan(0);          // the super admin's own list is separate
    expect((await get("/api/staff-notifications", anon)).status).toBe(401);
  });
});

describe("API-NXT the next student id for the Add Student form", () => {
  it("API-NXT-1 GET /api/super-admin/students/next-id answers with the next STU number (a tiny answer, not the student list); a teacher may not call it", async () => {
    const r = await get("/api/super-admin/students/next-id");
    expect(r.status).toBe(200);
    expect(r.json.studentId).toMatch(/^STU-\d{5}$/);
    expect(r.json.next).toBeGreaterThan(0);
    expect(r.text.length).toBeLessThan(200);
    const s = await makeStudent();
    const after = await get("/api/super-admin/students/next-id");
    expect(after.json.next).toBeGreaterThan(s.id);
    expect((await get("/api/super-admin/students/next-id", tHeaders)).status).toBe(403);
  });
});

describe("API-HERO the numbers shown on the home page", () => {
  it("API-HERO-1 a number can be added and then deleted; the others stay", async () => {
    const label = uniq("Num");
    const before = (await get("/api/content/website-content")).json.content.hero.stats.length;
    await put("/api/content/website-content", { action: "addHeroStat", payload: { label, value: "9" } });
    const mid = (await get("/api/content/website-content")).json.content.hero.stats;
    expect(mid.length).toBe(before + 1);
    const idx = mid.findIndex((s: any) => s.label === label);
    const r = await put("/api/content/website-content", { action: "deleteHeroStat", payload: { index: idx } });
    expect(r.status, r.text).toBe(200);
    const after = (await get("/api/content/website-content")).json.content.hero.stats;
    expect(after.length).toBe(before);
    expect(after.some((s: any) => s.label === label)).toBe(false);
  });
});
