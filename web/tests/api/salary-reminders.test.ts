// Staff attendance, last month's salary (Make a Payment -> expenditure), expense reminders with the daily timer, the teacher's
// own attendance and the staff phone registration. Salary rules themselves are unit-tested in tests/unit/salary.test.ts.
import { describe, it, expect, afterAll } from "vitest";
import { get, post, patch, del } from "../helpers/api";
import { makeTeacher, makeStaff, uniq, cleanupTestData } from "../helpers/fixtures";
import { db } from "../helpers/db";
import { mint, teacherSession, parentSession, accountantSession, cookieHeader } from "../helpers/session";
import { payMonth, schoolDate, computeSalary } from "../../src/lib/salary";

afterAll(() => cleanupTestData());

// covers: GET /api/super-admin/staff-attendance
// covers: POST /api/super-admin/staff-attendance
// covers: GET /api/super-admin/salary
// covers: POST /api/super-admin/salary/pay
// covers: GET /api/super-admin/expense-reminders
// covers: POST /api/super-admin/expense-reminders
// covers: PATCH /api/super-admin/expense-reminders/[id]
// covers: DELETE /api/super-admin/expense-reminders/[id]
// covers: GET /api/super-admin/expense-reminders/due
// covers: GET /api/super-admin/staff-notifications
// covers: POST /api/super-admin/staff-notifications
// covers: GET /api/teacher/my-attendance
// covers: POST /api/staff-devices
// covers: DELETE /api/staff-devices

const as = async (s: Parameters<typeof mint>[0]) => ({ cookie: cookieHeader(await mint(s)) });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const pastDay = (n: number) => new Date(Date.now() - n * 86400000).toISOString().split("T")[0];
const M = payMonth();                                   // the month the Salary screen shows
const dayOf = (n: number) => `${M.key}-${String(n).padStart(2, "0")}`;

// mark attendance of one teacher / staff member on given days of last month
type Att = "Present" | "Absent" | "Half Day Absent";
async function markTeacher(id: number, days: Record<number, Att>) {
  for (const [d, status] of Object.entries(days)) {
    const r = await post("/api/super-admin/teacher-attendance", { date: dayOf(Number(d)), markedBy: "Tester", entries: [{ teacherId: id, status }] });
    expect(r.status).toBe(200);
  }
}
async function markStaff(id: number, days: Record<number, Att>) {
  for (const [d, status] of Object.entries(days)) {
    const r = await post("/api/super-admin/staff-attendance", { date: dayOf(Number(d)), markedBy: "Tester", entries: [{ staffId: id, status }] });
    expect(r.status).toBe(200);
  }
}
const salaryRow = async (type: "teacher" | "staff", id: number) => (await get("/api/super-admin/salary")).json.rows.find((r: any) => r.personType === type && r.personId === id);

describe("API-STAFFATT staff attendance", () => {
  it("API-STAFFATT-1 mark a day, read it back, saving again updates the same day, history works", async () => {
    const a = await makeStaff(), b = await makeStaff();
    const date = pastDay(2);
    expect((await post("/api/super-admin/staff-attendance", { date, markedBy: "Tester", entries: [{ staffId: a.id, status: "Present" }, { staffId: b.id, status: "Absent" }] })).status).toBe(200);
    let rows = (await get(`/api/super-admin/staff-attendance?date=${date}`)).json.staff;
    expect(rows.find((r: any) => r.staff_id === a.id).status).toBe("Present");
    expect(rows.find((r: any) => r.staff_id === b.id).status).toBe("Absent");
    expect(rows.find((r: any) => r.staff_id === a.id).code).toBe(a.staffId);
    await post("/api/super-admin/staff-attendance", { date, markedBy: "Tester", entries: [{ staffId: b.id, status: "Present" }] });
    rows = (await get(`/api/super-admin/staff-attendance?date=${date}`)).json.staff;
    expect(rows.find((r: any) => r.staff_id === b.id).status).toBe("Present");
    expect((await get(`/api/super-admin/staff-attendance?staffId=${a.id}`)).json.records.some((r: any) => r.date.startsWith(date))).toBe(true);
  });
  it("API-STAFFATT-2 future dates, other statuses, unknown staff and empty lists are refused", async () => {
    const s = await makeStaff();
    expect((await post("/api/super-admin/staff-attendance", { date: pastDay(-3), entries: [{ staffId: s.id, status: "Present" }] })).status).toBe(400);
    expect((await post("/api/super-admin/staff-attendance", { date: pastDay(1), entries: [{ staffId: s.id, status: "Late" }] })).status).toBe(400);
    expect((await post("/api/super-admin/staff-attendance", { date: pastDay(1), entries: [{ staffId: 99999999, status: "Present" }] })).status).toBe(400);
    expect((await post("/api/super-admin/staff-attendance", { date: pastDay(1), entries: [] })).status).toBe(400);
    expect((await get("/api/super-admin/staff-attendance?date=bad")).status).toBe(400);
  });
  it("API-STAFFATT-4 a staff member can be marked Half Day Absent (HA)", async () => {
    const s = await makeStaff();
    const date = pastDay(4);
    expect((await post("/api/super-admin/staff-attendance", { date, markedBy: "Tester", entries: [{ staffId: s.id, status: "Half Day Absent" }] })).status).toBe(200);
    const rows = (await get(`/api/super-admin/staff-attendance?date=${date}`)).json.staff;
    expect(rows.find((r: any) => r.staff_id === s.id).status).toBe("Half Day Absent");
  });
  it("API-STAFFATT-3 the accountant may use it; a teacher and a parent may not", async () => {
    const s = await makeStaff(), t = await makeTeacher();
    const body = { date: pastDay(1), markedBy: "x", entries: [{ staffId: s.id, status: "Present" }] };
    const acc = await as(accountantSession(1));
    expect((await post("/api/super-admin/staff-attendance", body, acc)).status).toBe(200);
    expect((await get("/api/super-admin/staff-attendance", acc)).status).toBe(200);
    const tch = await as(teacherSession(t));
    expect((await get("/api/super-admin/staff-attendance", tch)).status).toBe(403);
    expect((await post("/api/super-admin/staff-attendance", body, tch)).status).toBe(403);
    expect((await get("/api/super-admin/staff-attendance", await as(parentSession("9000000000")))).status).toBe(403);
  });
});

describe("API-SAL last month's salary and Make a Payment", () => {
  it("API-SAL-1 only the super admin sees or pays salary", async () => {
    const t = await makeTeacher();
    for (const who of [await as(accountantSession(1)), await as(teacherSession(t)), await as(parentSession("9000000000"))]) {
      expect((await get("/api/super-admin/salary", who)).status).toBe(403);
      expect((await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash" }, who)).status).toBe(403);
    }
    const ok = await get("/api/super-admin/salary");
    expect(ok.status).toBe(200);
    expect(ok.json.month).toBe(M.key);
    expect(ok.json.daysInMonth).toBe(M.days);
  });

  it("API-SAL-2 the table follows the document: 3 absent = 1 paid leave + deduction of the other days; unmarked days are present", async () => {
    const t = await makeTeacher({ salary: 30000 });
    const s = await makeStaff({ salary: 21000 });
    await markTeacher(t.id, { 1: "Present", 2: "Present", 3: "Absent", 4: "Absent", 5: "Absent" });   // 2 present, 3 absent, the rest unmarked
    const tr = await salaryRow("teacher", t.id);
    expect(tr.role).toBe("Teacher");
    expect(tr.present).toBe(2);
    expect(tr.absent).toBe(3);
    expect(tr.paidLeave).toBe(1);
    expect(tr.cutoff).toBe(2);
    expect(tr.actual).toBe(30000);
    expect(tr.payable).toBe(computeSalary(30000, 3, M.days).payable);
    expect(tr.payable).toBe(Math.round(30000 - (30000 / M.days) * 2));
    expect(tr.status).toBe("Pending");
    const sr = await salaryRow("staff", s.id);              // no attendance at all: nothing is deducted
    expect(sr.role).toBe("Driver");
    expect(sr.absent).toBe(0);
    expect(sr.payable).toBe(21000);
    // one absent day is covered by the one paid leave
    await markStaff(s.id, { 7: "Absent" });
    const sr2 = await salaryRow("staff", s.id);
    expect(sr2.paidLeave).toBe(1);
    expect(sr2.cutoff).toBe(0);
    expect(sr2.payable).toBe(21000);
  });

  it("API-SAL-10 a half day absent (HA) counts as half a day: 1 FA + 1 HA = 1.5 absent, 1 paid leave, half a day deducted", async () => {
    const t = await makeTeacher({ salary: 30000 });
    await markTeacher(t.id, { 2: "Absent", 3: "Half Day Absent" });
    const r = await salaryRow("teacher", t.id);
    expect(r.fullAbsent).toBe(1);
    expect(r.halfAbsent).toBe(1);
    expect(r.absent).toBe(1.5);
    expect(r.paidLeave).toBe(1);
    expect(r.cutoff).toBe(0.5);
    expect(r.payable).toBe(Math.round(30000 - (30000 / M.days) * 0.5));
    // two half days only = one day, covered by the paid leave
    const s = await makeStaff({ salary: 21000 });
    await markStaff(s.id, { 4: "Half Day Absent", 5: "Half Day Absent" });
    const sr = await salaryRow("staff", s.id);
    expect(sr.absent).toBe(1);
    expect(sr.cutoff).toBe(0);
    expect(sr.payable).toBe(21000);
    // paying keeps the half-day figures
    const pay = await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash" });
    expect(pay.status, pay.text).toBe(200);
    const paid = await salaryRow("teacher", t.id);
    expect(paid.status).toBe("Paid");
    expect(paid.absent).toBe(1.5);
    expect(paid.cutoff).toBe(0.5);
  });

  it("API-SAL-3 Make a Payment: status Paid, exactly one expenditure of the calculated amount, a second payment is refused", async () => {
    const t = await makeTeacher({ salary: 30000 });
    await markTeacher(t.id, { 3: "Absent", 4: "Absent", 5: "Absent" });
    const row = await salaryRow("teacher", t.id);
    const before = (await get("/api/super-admin/expenditures")).json.expenditures.length;
    const pay = await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash" });
    expect(pay.status).toBe(200);
    expect(pay.json.payable).toBe(row.payable);
    expect(pay.json.edited).toBe(false);
    const after = await salaryRow("teacher", t.id);
    expect(after.status).toBe("Paid");
    expect(after.calculatedPayable).toBe(row.payable);
    expect(after.paymentMode).toBe("Cash");
    const exps = (await get("/api/super-admin/expenditures")).json.expenditures;
    expect(exps.length).toBe(before + 1);
    const e = exps.find((x: any) => x.id === pay.json.expenditureId);
    expect(e.category).toBe("Staff & Salary");
    expect(e.amount).toBe(row.payable);
    expect(e.paid_to).toBe(t.name);
    expect(e.description).toContain(M.label);
    const again = await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash" });
    expect(again.status).toBe(409);
    expect(again.json.error).toMatch(/already paid/);
    expect((await get("/api/super-admin/expenditures")).json.expenditures.length).toBe(before + 1);
  });

  it("API-SAL-4 a paid month keeps the paid figures even if attendance or salary is edited afterwards", async () => {
    const s = await makeStaff({ salary: 20000 });
    await markStaff(s.id, { 3: "Absent", 4: "Absent" });
    const paidRow = await salaryRow("staff", s.id);
    expect((await post("/api/super-admin/salary/pay", { personType: "staff", personId: s.id, paymentMode: "Cash" })).status).toBe(200);
    await markStaff(s.id, { 5: "Absent", 6: "Absent", 8: "Absent" });
    const frozen = await salaryRow("staff", s.id);
    expect(frozen.status).toBe("Paid");
    expect(frozen.payable).toBe(paidRow.payable);
    expect(frozen.absent).toBe(paidRow.absent);
  });

  it("API-SAL-5 two clicks at the same moment (or two app copies) pay once", async () => {
    const t = await makeTeacher({ salary: 18000 });
    const before = (await get("/api/super-admin/expenditures")).json.expenditures.length;
    const results = await Promise.all([1, 2, 3, 4].map(() => post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash" })));
    expect(results.filter(r => r.status === 200).length).toBe(1);
    expect(results.filter(r => r.status === 409).length).toBe(3);
    expect((await get("/api/super-admin/expenditures")).json.expenditures.length).toBe(before + 1);
  });

  it("API-SAL-6 bad requests: no payment mode, a mode that does not exist, unknown person, zero salary", async () => {
    const t = await makeTeacher({ salary: 15000 });
    const zero = await makeStaff({ salary: 0 });
    expect((await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id })).status).toBe(400);
    expect((await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Bitcoin" })).status).toBe(400);
    expect((await post("/api/super-admin/salary/pay", { personType: "teacher", personId: 99999999, paymentMode: "Cash" })).status).toBe(404);
    expect((await post("/api/super-admin/salary/pay", { personType: "cook", personId: 1, paymentMode: "Cash" })).status).toBe(400);
    const z = await post("/api/super-admin/salary/pay", { personType: "staff", personId: zero.id, paymentMode: "Cash" });
    expect(z.status).toBe(400);
    expect(z.json.error).toMatch(/salary/i);
    expect((await salaryRow("teacher", t.id)).status).toBe("Pending");
  });

  it("API-SAL-7 the super admin can edit the amount in the payment popup: the edited amount is paid, recorded in the expenditure and shown as Payable; the calculated amount is kept", async () => {
    const t = await makeTeacher({ salary: 30000 });
    await markTeacher(t.id, { 3: "Absent", 4: "Absent", 5: "Absent" });
    const row = await salaryRow("teacher", t.id);
    const before = (await get("/api/super-admin/expenditures")).json.expenditures.length;
    const pay = await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash", amount: 29500 });
    expect(pay.status).toBe(200);
    expect(pay.json.payable).toBe(29500);
    expect(pay.json.calculatedPayable).toBe(row.payable);
    expect(pay.json.edited).toBe(true);
    const after = await salaryRow("teacher", t.id);
    expect(after.status).toBe("Paid");
    expect(after.payable).toBe(29500);                       // the updated amount shows in Payable
    expect(after.calculatedPayable).toBe(row.payable);
    const exps = (await get("/api/super-admin/expenditures")).json.expenditures;
    expect(exps.length).toBe(before + 1);
    const e = exps.find((x: any) => x.id === pay.json.expenditureId);
    expect(e.amount).toBe(29500);
    expect(e.remarks).toContain("edited");
    // a second payment, edited or not, is still refused
    expect((await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash", amount: 100 })).status).toBe(409);
  });

  it("API-SAL-8 an edited amount must be a whole-rupee number above zero and not absurdly large; an accountant still cannot pay; the same amount as calculated is not marked edited", async () => {
    const t = await makeTeacher({ salary: 25000 });
    for (const bad of [0, -5, "abc", 10_000_001]) {
      expect((await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash", amount: bad })).status, String(bad)).toBe(400);
    }
    expect((await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash", amount: 5000 }, await as(accountantSession(1)))).status).toBe(403);
    expect((await salaryRow("teacher", t.id)).status).toBe("Pending");
    const same = await post("/api/super-admin/salary/pay", { personType: "teacher", personId: t.id, paymentMode: "Cash", amount: 25000 });
    expect(same.status).toBe(200);
    expect(same.json.edited).toBe(false);
  });

  it("API-SAL-9 an amount may also be entered for someone whose salary on file is zero (the super admin decides the amount)", async () => {
    const z = await makeStaff({ salary: 0 });
    const r = await post("/api/super-admin/salary/pay", { personType: "staff", personId: z.id, paymentMode: "Cash", amount: 4000 });
    expect(r.status).toBe(200);
    expect((await salaryRow("staff", z.id)).payable).toBe(4000);
  });
});

describe("API-REM expense reminders", () => {
  const body = (over: Record<string, unknown> = {}) => ({ remindDate: schoolDate(), amount: 10000, description: uniq("Rem"), daysBefore: 3, remindTime: "10:00 AM", ...over });

  it("API-REM-1 create, list, mark as paid, delete (super admin and accountant)", async () => {
    const acc = await as(accountantSession(1));
    const d = uniq("Rem");
    const made = await post("/api/super-admin/expense-reminders", body({ description: d, remindTime: "11:30 PM", remindDate: pastDay(-5) }), acc);
    expect(made.status).toBe(200);
    let list = (await get("/api/super-admin/expense-reminders")).json.reminders;
    const r = list.find((x: any) => x.id === made.json.id);
    expect(r.status).toBe("Active");
    expect(r.remind_time).toBe("23:30");
    expect(r.days_before).toBe(3);
    expect(r.amount).toBe(10000);
    expect((await get("/api/super-admin/expense-reminders", acc)).status).toBe(200);
    expect((await patch(`/api/super-admin/expense-reminders/${made.json.id}`, { markPaid: true })).status).toBe(200);
    list = (await get("/api/super-admin/expense-reminders")).json.reminders;
    expect(list.find((x: any) => x.id === made.json.id).status).toBe("Paid");
    expect((await del(`/api/super-admin/expense-reminders/${made.json.id}`)).status).toBe(200);
    expect((await get("/api/super-admin/expense-reminders")).json.reminders.some((x: any) => x.id === made.json.id)).toBe(false);
    expect((await del(`/api/super-admin/expense-reminders/${made.json.id}`)).status).toBe(404);
    expect((await patch("/api/super-admin/expense-reminders/99999999", { markPaid: true })).status).toBe(404);
  });

  it("API-REM-2 the form is checked: date, amount, description, days, time", async () => {
    for (const bad of [
      body({ remindDate: "" }), body({ remindDate: pastDay(3) }), body({ amount: 0 }), body({ amount: "abc" }), body({ description: "  " }),
      body({ daysBefore: -1 }), body({ daysBefore: 366 }), body({ daysBefore: 1.5 }), body({ daysBefore: "" }), body({ daysBefore: undefined }), body({ remindTime: "" }), body({ remindTime: "25:00" }),
    ]) {
      const r = await post("/api/super-admin/expense-reminders", bad);
      expect(r.status, JSON.stringify(bad)).toBe(400);
    }
  });

  it("API-REM-3 teachers and parents cannot use reminders", async () => {
    const t = await makeTeacher();
    for (const who of [await as(teacherSession(t)), await as(parentSession("9000000000"))]) {
      expect((await get("/api/super-admin/expense-reminders", who)).status).toBe(403);
      expect((await post("/api/super-admin/expense-reminders", body(), who)).status).toBe(403);
      expect((await get("/api/super-admin/staff-notifications", who)).status).toBe(403);
    }
  });

  it("API-REM-4 the timer alerts once a day from N days before the reminder date, not earlier, and stops when it is Paid", async () => {
    const d = uniq("Rem");
    // due in 2 days, alerts start 3 days before: today is inside the window, so the alert comes today
    const made = await post("/api/super-admin/expense-reminders", body({ description: d, remindDate: pastDay(-2), daysBefore: 3, remindTime: "12:00 AM" }));
    expect(made.status).toBe(200);
    // due in 10 days, alerts start 2 days before: nothing yet
    const later = await post("/api/super-admin/expense-reminders", body({ description: uniq("Rem"), remindDate: pastDay(-10), daysBefore: 2, remindTime: "12:00 AM" }));
    // due in 4 days, alerts start 3 days before: starts tomorrow, nothing today
    const tomorrow = await post("/api/super-admin/expense-reminders", body({ description: uniq("Rem"), remindDate: pastDay(-4), daysBefore: 3, remindTime: "12:00 AM" }));
    const find = async () => (await get("/api/super-admin/staff-notifications")).json.notifications.filter((n: any) => n.reminder_id === made.json.id);
    let found: any[] = [];
    for (let i = 0; i < 20 && found.length === 0; i++) { await sleep(1000); found = await find(); }   // the test server checks every 2 s
    expect(found.length, "no alert arrived").toBe(1);
    expect(found[0].body).toContain(d);
    expect(found[0].body).toContain("10,000");
    expect(found[0].body).toContain("due in 2 days");
    expect(found[0].fire_date).toBe(schoolDate());
    await sleep(6000);                                                            // several more checks: still one alert for today
    expect((await find()).length).toBe(1);
    const all = (await get("/api/super-admin/staff-notifications")).json;
    expect(all.notifications.some((n: any) => n.reminder_id === later.json.id)).toBe(false);
    expect(all.notifications.some((n: any) => n.reminder_id === tomorrow.json.id)).toBe(false);
    expect(all.unread).toBeGreaterThan(0);
    expect((await post("/api/super-admin/staff-notifications", { markRead: true })).status).toBe(200);
    expect((await get("/api/super-admin/staff-notifications")).json.unread).toBe(0);
    // 0 days before and due today: alerts today; marked Paid straight away: never alerts
    const today0 = await post("/api/super-admin/expense-reminders", body({ description: uniq("Rem"), remindDate: schoolDate(), daysBefore: 0, remindTime: "12:00 AM" }));
    const paid = await post("/api/super-admin/expense-reminders", body({ description: uniq("Rem"), remindDate: schoolDate(), daysBefore: 0, remindTime: "12:00 AM" }));
    await patch(`/api/super-admin/expense-reminders/${paid.json.id}`, { markPaid: true });
    await sleep(6000);
    const n2 = (await get("/api/super-admin/staff-notifications")).json.notifications;
    expect(n2.some((n: any) => n.reminder_id === today0.json.id && n.body.includes("due today"))).toBe(true);
    expect(n2.some((n: any) => n.reminder_id === paid.json.id)).toBe(false);
  }, 60_000);

  it("API-REM-5 an unpaid reminder keeps alerting after its due date (overdue) and shows in /due until it is marked Paid", async () => {
    const d = uniq("Rem");
    // the form refuses past dates, so an overdue reminder is put straight into the table (as if it had been created earlier)
    const id = Number(db().prepare(`INSERT INTO expense_reminders (remind_date, amount, description, days_before, remind_time, status, created_at) VALUES (?,?,?,?,?, 'Active', ?)`)
      .run(pastDay(3), 7500, d, 2, "00:00", new Date().toISOString()).lastInsertRowid);
    const later = await post("/api/super-admin/expense-reminders", body({ description: uniq("Rem"), remindDate: pastDay(-10), daysBefore: 2, remindTime: "12:00 AM" }));
    const due = async () => (await get("/api/super-admin/expense-reminders/due")).json.reminders as any[];
    const first = await get("/api/super-admin/expense-reminders/due");
    expect(first.status).toBe(200);
    const mine = (await due()).find(r => r.id === id);
    expect(mine, "overdue reminder missing from /due").toBeTruthy();
    expect(mine.body).toContain(d);
    expect(mine.body).toContain("overdue by 3 days");
    expect((await due()).some(r => r.id === later.json.id)).toBe(false);          // its window has not started
    // the daily timer alerts for it too
    let found: any[] = [];
    for (let i = 0; i < 20 && found.length === 0; i++) { await sleep(1000); found = (await get("/api/super-admin/staff-notifications")).json.notifications.filter((n: any) => n.reminder_id === id); }
    expect(found.length, "no overdue alert arrived").toBe(1);
    expect(found[0].body).toContain("overdue by 3 days");
    // a time later today is not due yet; Paid removes it
    db().prepare(`UPDATE expense_reminders SET remind_time = '23:59' WHERE id = ?`).run(id);
    const nowMin = new Date(Date.now() + 5.5 * 3600000).getUTCHours() * 60 + new Date(Date.now() + 5.5 * 3600000).getUTCMinutes();
    if (nowMin < 23 * 60 + 59) expect((await due()).some(r => r.id === id)).toBe(false);
    db().prepare(`UPDATE expense_reminders SET remind_time = '00:00' WHERE id = ?`).run(id);
    expect((await due()).some(r => r.id === id)).toBe(true);
    expect((await patch(`/api/super-admin/expense-reminders/${id}`, { markPaid: true })).status).toBe(200);
    expect((await due()).some(r => r.id === id)).toBe(false);
  }, 60_000);

  it("API-REM-6 /due is for the office only", async () => {
    const t = await makeTeacher();
    expect((await get("/api/super-admin/expense-reminders/due", await as(accountantSession(1)))).status).toBe(200);
    for (const who of [await as(teacherSession(t)), await as(parentSession("9000000000"))]) {
      expect((await get("/api/super-admin/expense-reminders/due", who)).status).toBe(403);
    }
  });
});

describe("API-TMY a teacher's own attendance", () => {
  it("API-TMY-1 today, this month and overall for the logged-in teacher only", async () => {
    const t = await makeTeacher(), other = await makeTeacher();
    const today = schoolDate();
    await post("/api/super-admin/teacher-attendance", { date: today, markedBy: "x", entries: [{ teacherId: t.id, status: "Absent" }, { teacherId: other.id, status: "Present" }] });
    await post("/api/super-admin/teacher-attendance", { date: pastDay(40), markedBy: "x", entries: [{ teacherId: t.id, status: "Present" }] });
    await post("/api/super-admin/teacher-attendance", { date: pastDay(41), markedBy: "x", entries: [{ teacherId: t.id, status: "Present" }] });
    const r = await get("/api/teacher/my-attendance", await as(teacherSession(t)));
    expect(r.status).toBe(200);
    expect(r.json.today).toEqual({ date: today, status: "Absent" });
    expect(r.json.overall.marked).toBe(3);
    expect(r.json.overall.present).toBe(2);
    expect(r.json.overall.absent).toBe(1);
    expect(r.json.overall.percent).toBe(67);
    expect(r.json.days.length).toBe(3);
    expect(r.json.month.label).toMatch(/\d{4}/);
    const o = await get("/api/teacher/my-attendance", await as(teacherSession(other)));
    expect(o.json.overall.marked).toBe(1);
    expect(o.json.today.status).toBe("Present");
  });
  it("API-TMY-3 full day (FA) and half day (HA) absences are counted apart; a half day is half present", async () => {
    const t = await makeTeacher();
    await post("/api/super-admin/teacher-attendance", { date: pastDay(50), markedBy: "x", entries: [{ teacherId: t.id, status: "Present" }] });
    await post("/api/super-admin/teacher-attendance", { date: pastDay(51), markedBy: "x", entries: [{ teacherId: t.id, status: "Absent" }] });
    await post("/api/super-admin/teacher-attendance", { date: pastDay(52), markedBy: "x", entries: [{ teacherId: t.id, status: "Half Day Absent" }] });
    const r = await get("/api/teacher/my-attendance", await as(teacherSession(t)));
    expect(r.status).toBe(200);
    expect(r.json.overall).toMatchObject({ present: 1, fullAbsent: 1, halfAbsent: 1, absent: 1.5, marked: 3, percent: 50 });
    expect(r.json.days.map((d: any) => d.status)).toContain("Half Day Absent");
  });
  it("API-TMY-2 a parent cannot read it", async () => {
    expect((await get("/api/teacher/my-attendance", await as(parentSession("9000000000")))).status).toBe(403);
  });
});

describe("API-DEV staff phones register for reminder push", () => {
  const token = "x".repeat(40) + Date.now();
  it("API-DEV-1 super admin, accountant and teacher may register and remove a token; a parent may not", async () => {
    const t = await makeTeacher();
    expect((await post("/api/staff-devices", { token }, await as(accountantSession(1)))).status).toBe(200);
    expect((await post("/api/staff-devices", { token })).status).toBe(200);          // same token again: updated, not duplicated
    expect((await post("/api/staff-devices", { token: "short" })).status).toBe(400);
    expect((await post("/api/staff-devices", { token }, await as(teacherSession(t)))).status).toBe(200);   // teachers get notifications too
    expect((await post("/api/staff-devices", { token }, await as(parentSession("9000000000")))).status).toBe(403);
    expect((await del("/api/staff-devices", { token })).status).toBe(200);
  });
});
