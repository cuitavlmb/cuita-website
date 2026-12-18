// TRG: Trigger Notification > Pending Fee Reminder. Every student's pending fee (total - paid) by class / section, and a
// reminder that reaches only the parents of students with a pending fee in the chosen scope.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { get, post, withCookie } from "../helpers/api";
import { makeStudent, makeTeacher, cleanupTestData } from "../helpers/fixtures";
import { count, one } from "../helpers/db";
import { mint, accountantSession, teacherSession, parentSession } from "../helpers/session";
import { schoolDate } from "../../src/lib/salary";

// covers: GET /api/super-admin/notification-triggers/pending-fees
// covers: POST /api/super-admin/notification-triggers/pending-fees
// covers: GET /api/parent/notifications
// covers: POST /api/parent/notifications

const URL_ = "/api/super-admin/notification-triggers/pending-fees";
type Kid = Awaited<ReturnType<typeof makeStudent>>;
let owes: Kid, paidUp: Kid, part: Kid, other: Kid;
const key = (k: Kid) => `fee-reminder-${k.id}-${schoolDate()}`;
const reminders = (k: Kid) => count("notifications", "phone = ? AND dedupe_key = ?", k.fatherPhone, key(k));
const rowOf = (rows: any[], k: Kid) => rows.find(r => r.id === k.id);

beforeAll(async () => {
  owes = await makeStudent({ class: "3", section: "B", tuitionFee: 6000 });
  paidUp = await makeStudent({ class: "3", section: "B", tuitionFee: 2000 });
  part = await makeStudent({ class: "3", section: "A", tuitionFee: 5000 });
  other = await makeStudent({ class: "4", section: "A", tuitionFee: 7000 });
  for (const [k, amount] of [[paidUp, null], [part, 1500]] as const) {
    const due = rowOf((await get(`${URL_}?class=3`)).json.rows, k).pending;
    const r = await post("/api/super-admin/fee-collections", { studentId: k.id, studentName: k.name, class: "3", amount: amount ?? due, paymentMode: "Cash" });
    expect(r.status, r.text).toBe(200);
  }
});
afterAll(() => cleanupTestData());

describe("API-TRG pending fee reminder", () => {
  it("API-TRG-1 pending = total - paid (never below 0); Class and Section narrow the list", async () => {
    const r = await get(`${URL_}?class=3&section=B`);
    expect(r.status, r.text).toBe(200);
    const rows = r.json.rows as any[];
    expect(rows.every(x => x.classId === "3" && x.section === "B")).toBe(true);
    expect(rowOf(rows, paidUp).pending).toBe(0);
    const o = rowOf(rows, owes);
    expect(o.pending).toBe(o.totalFee - o.paid);
    expect(o.pending).toBeGreaterThan(0);
    expect(rowOf(rows, part)).toBeUndefined();                       // section A
    const p = rowOf((await get(`${URL_}?class=3`)).json.rows, part);  // all sections of class 3
    expect(p.paid).toBe(1500);
    expect(p.pending).toBe(p.totalFee - 1500);
    const all = (await get(`${URL_}?class=all&section=B`)).json;     // a section without a class = everyone
    expect(rowOf(all.rows, other)).toBeTruthy();
    expect(all.summary.withDues).toBe((all.rows as any[]).filter(x => x.pending > 0).length);
  });

  it("API-TRG-2 triggering Class 3 B reminds only that section's parents with a pending fee; a repeat does not duplicate", async () => {
    const r = await post(URL_, { class: "3", section: "B" });
    expect(r.status, r.text).toBe(200);
    expect(r.json.sent).toBeGreaterThan(0);
    expect(reminders(owes)).toBe(1);
    expect(reminders(paidUp)).toBe(0);                               // no dues: never notified
    expect(reminders(part)).toBe(0);                                 // other section
    expect(reminders(other)).toBe(0);                                // other class
    const n = one("SELECT type, title, body FROM notifications WHERE phone = ? AND dedupe_key = ?", owes.fatherPhone, key(owes));
    expect(n.type).toBe("fee");
    expect(n.title).toBe("Fee reminder");
    expect(n.body).toContain(owes.name);
    expect(n.body).toMatch(/₹[\d,]+ school fee is pending/);
    await post(URL_, { class: "3", section: "B" });
    expect(reminders(owes)).toBe(1);
    expect(one("SELECT class_id, section, sent_by FROM notification_trigger_log ORDER BY id DESC LIMIT 1")).toMatchObject({ class_id: "3", section: "B" });
    expect((await get(URL_ + "?class=3")).json.lastSent).toMatchObject({ class_id: "3", section: "B" });
  });

  it("API-TRG-3 triggering a whole class reaches every section of it", async () => {
    const r = await post(URL_, { class: "3", section: "all" });
    expect(r.status, r.text).toBe(200);
    expect(reminders(part)).toBe(1);
    expect(reminders(paidUp)).toBe(0);
    expect(reminders(other)).toBe(0);
  });

  it("API-TRG-5 the parent website's bell shows the fee reminder; opening it marks it read; another family sees nothing of it", async () => {
    const me = withCookie(await mint(parentSession(owes.fatherPhone)));
    const r = await get("/api/parent/notifications", me);
    expect(r.status, r.text).toBe(200);
    const fee = (r.json.notifications as any[]).find(n => n.type === "fee" && n.title === "Fee reminder");
    expect(fee).toBeTruthy();
    expect(fee.body).toContain(owes.name);
    expect(r.json.unread).toBeGreaterThan(0);
    expect((await post("/api/parent/notifications", { markRead: true }, me)).status).toBe(200);
    expect((await get("/api/parent/notifications", me)).json.unread).toBe(0);
    const theirs = (await get("/api/parent/notifications", withCookie(await mint(parentSession(other.fatherPhone))))).json.notifications as any[];
    expect(theirs.some(n => String(n.body).includes(owes.name))).toBe(false);
    expect((await get("/api/parent/notifications", withCookie(await mint(accountantSession(1))))).status).toBe(403);
  });

  it("API-TRG-4 the accountant may use it; a teacher and a parent may not", async () => {
    const acc = withCookie(await mint(accountantSession(1)));
    expect((await get(URL_ + "?class=4", acc)).status).toBe(200);
    expect((await post(URL_, { class: "4", section: "A" }, acc)).status).toBe(200);
    expect(reminders(other)).toBe(1);
    const t = withCookie(await mint(teacherSession(await makeTeacher())));
    const p = withCookie(await mint(parentSession(owes.fatherPhone)));
    for (const h of [t, p]) {
      expect((await get(URL_, h)).status).toBe(403);
      expect((await post(URL_, {}, h)).status).toBe(403);
    }
  });
});
