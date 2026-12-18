import { describe, it, expect, afterAll } from "vitest";
import { get, post, del } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, all, count } from "../helpers/db";

// students that can be paid against (a payment may not exceed the fee still due)
const stu = (o: Record<string, unknown> = {}) => makeStudent({ tuitionFee: 100000, ...o });
const classes: string[] = [];
afterAll(async () => {
  cleanupTestData();
  for (const c of classes) await del("/api/super-admin/classes", { id: c });
});
async function newClass() {
  const r = await post("/api/super-admin/classes", { name: uniq("FeeClass").replace(/_/g, " "), sections: ["A", "B"] });
  classes.push(r.json.id);
  return r.json.id as string;
}

const pay = (studentId: number, amount: number, over: Record<string, unknown> = {}) =>
  post("/api/super-admin/fee-collections", { studentId, studentName: "x", class: "1", section: "A", school: "CUITA School", amount, receiptNo: uniq("RCP"), fbTuitionFee: amount, paymentMode: "Cash", collectedBy: "Tester", ...over });

describe("API-FEE fee collections", () => {
  it("API-FEE-1 a payment is stored and appears for that student only", async () => {
    const a = await stu(), b = await stu();
    const r = await pay(a.id, 2500, { remarks: "Term 1" });
    expect(r.status).toBe(200);
    expect(one("SELECT amount, payment_mode, collected_by, remarks, fb_tuition_fee FROM fee_collections WHERE id = ?", r.json.id)).toEqual({ amount: 2500, payment_mode: "Cash", collected_by: "Tester", remarks: "Term 1", fb_tuition_fee: 2500 });
    const list = await get(`/api/super-admin/fee-collections?student_id=${a.id}`);
    expect(list.json.feeCollections).toHaveLength(1);
    expect((await get(`/api/super-admin/fee-collections?student_id=${b.id}`)).json.feeCollections).toHaveLength(0);
  });

  it("API-FEE-2 fees_paid on the student list is the sum of that student's payments", async () => {
    const s = await stu();
    await pay(s.id, 1000); await pay(s.id, 250);
    const g = await get(`/api/super-admin/students/${s.id}`);
    expect(g.json.student.fees_paid).toBe(1250);
  });

  it("API-FEE-3 the receipt number is unique; a duplicate is refused", async () => {
    const s = await stu();
    const no = uniq("RCPDUP");
    expect((await pay(s.id, 10, { receiptNo: no })).status).toBe(200);
    const dup = await pay(s.id, 10, { receiptNo: no });
    expect(dup.status).toBeGreaterThanOrEqual(400);
    expect(count("fee_collections", "receipt_no = ?", no)).toBe(1);
  });

  it("API-FEE-4 a duplicate receipt gives a readable 409 instead of a raw database error", async () => {
    const s = await stu();
    const no = uniq("RCPDUP2");
    await pay(s.id, 10, { receiptNo: no });
    const dup = await pay(s.id, 10, { receiptNo: no });
    expect(dup.status).toBe(409);
  });

  it("API-FEE-5 zero and negative payment amounts are refused", async () => {
    const s = await stu();
    expect((await pay(s.id, 0)).status).toBe(400);
    expect((await pay(s.id, -500)).status).toBe(400);
  });

  it("API-FEE-6 a payment without a student id is refused with a clear error", async () => {
    const r = await post("/api/super-admin/fee-collections", { amount: 100, receiptNo: uniq("RCPNO") });
    expect(r.status).toBe(400);
  });

  it("API-FEE-7 a payment larger than the fees due is flagged or refused", async () => {
    const s = await stu({ tuitionFee: 1000 });
    const r = await pay(s.id, 999999);
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it("API-FEE-8 the receipt breakdown adds up to the amount", async () => {
    const s = await stu();
    const r = await pay(s.id, 1000, { fbTuitionFee: 300, fbVanFee: 100 });   // breakdown 400 != 1000
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it("API-FEE-9 filtering by school works", async () => {
    const s = await stu();
    await pay(s.id, 5, { school: "CUITA School" });
    const r = await get("/api/super-admin/fee-collections?school=CUITA%20School");
    expect(r.json.feeCollections.some((c: any) => c.student_id === s.id)).toBe(true);
    expect((await get("/api/super-admin/fee-collections?school=No%20Such%20School")).json.feeCollections).toEqual([]);
  });
});

describe("API-FST fee structure (class fee templates)", () => {
  it("API-FST-1 saving a template creates the row + history, and applies base fees to matching students (discounts untouched)", async () => {
    const cls = await newClass();
    const a = await stu({ class: cls, section: "A", tuitionFee: 1, tuitionFeeDiscount: 100 });
    const b = await stu({ class: cls, section: "B" });
    const r = await post("/api/super-admin/fee-structure", { class: cls, section: "", studentType: "Regular", tuitionFee: 12000, booksFee: 800, developmentFee: 500, lastUpdatedBy: "T" });
    expect(r.status).toBe(200);
    expect(r.json.studentsUpdated).toBe(2);
    expect(one("SELECT tuition_fee, tuition_fee_discount, books_fee, development_fee FROM students WHERE id = ?", a.id)).toEqual({ tuition_fee: 12000, tuition_fee_discount: 100, books_fee: 800, development_fee: 500 });
    expect(one("SELECT tuition_fee FROM students WHERE id = ?", b.id).tuition_fee).toBe(12000);
    const list = await get("/api/super-admin/fee-structure");
    const row = list.json.feeStructures.find((f: any) => f.class === cls && f.student_type === "Regular" && f.section === "");
    expect(row.tuition_fee).toBe(12000);
    expect(row.edit_history.length).toBeGreaterThanOrEqual(1);
  });

  it("API-FST-2 changing a template records a readable diff in the history", async () => {
    const cls = await newClass();
    await post("/api/super-admin/fee-structure", { class: cls, tuitionFee: 1000 });
    await post("/api/super-admin/fee-structure", { class: cls, tuitionFee: 1500 });
    const hist = all("SELECT changes FROM fee_structure_history WHERE class = ? ORDER BY id", cls).map((h: any) => h.changes);
    expect(hist.some((h: string) => /Tuition Fee/.test(h) && h.includes("1,000") && h.includes("1,500"))).toBe(true);
  });

  it("API-FST-3 a template for another student type or class does not touch other students", async () => {
    const cls = await newClass();
    const regular = await stu({ class: cls, section: "A", studentType: "Regular", tuitionFee: 5 });
    const newAdm = await stu({ class: cls, section: "A", studentType: "New Admission", tuitionFee: 6 });
    await post("/api/super-admin/fee-structure", { class: cls, studentType: "Regular", tuitionFee: 9000 });
    expect(one("SELECT tuition_fee FROM students WHERE id = ?", regular.id).tuition_fee).toBe(9000);
    expect(one("SELECT tuition_fee FROM students WHERE id = ?", newAdm.id).tuition_fee).toBe(6);
  });

  it("API-FST-4 inactive students are not changed by a template", async () => {
    const cls = await newClass();
    const s = await stu({ class: cls, section: "A", tuitionFee: 7 });
    await (await import("../helpers/api")).patch(`/api/super-admin/students/${s.id}`, { isActive: false });
    await post("/api/super-admin/fee-structure", { class: cls, tuitionFee: 9999 });
    expect(one("SELECT tuition_fee FROM students WHERE id = ?", s.id).tuition_fee).toBe(7);
  });

  it("API-FST-5 negative fee amounts are refused", async () => {
    const cls = await newClass();
    const r = await post("/api/super-admin/fee-structure", { class: cls, tuitionFee: -500 });
    expect(r.status).toBe(400);
  });
});

const att = (classId: string, section: string, date: string, entries: any[], extra: Record<string, unknown> = {}) =>
  post("/api/super-admin/attendance", { classId, section, date, entries, ...extra });

describe("API-ATT attendance", () => {
  it("API-ATT-1 save a day, read it back with statuses per student", async () => {
    const a = await stu(), b = await stu();
    const r = await att("1", "A", "2031-05-05", [{ studentId: a.id, status: "Present" }, { studentId: b.id, status: "Absent" }]);
    expect(r.status).toBe(200);
    const g = await get("/api/super-admin/attendance?class=1&section=A&date=2031-05-05");
    const rec = g.json.records.find((x: any) => x.id === r.json.id);
    expect(rec.entries.map((e: any) => [e.studentId, e.status]).sort()).toEqual([[a.id, "Present"], [b.id, "Absent"]].sort());
  });

  it("API-ATT-2 saving the same class/section/day again replaces entries (no duplicates)", async () => {
    const a = await stu();
    const first = await att("1", "A", "2031-05-06", [{ studentId: a.id, status: "Present" }]);
    const second = await att("1", "A", "2031-05-06", [{ studentId: a.id, status: "Absent" }]);
    expect(second.json.id).toBe(first.json.id);
    expect(all("SELECT status FROM attendance_entries WHERE attendance_record_id = ? AND student_id = ?", first.json.id, a.id)).toEqual([{ status: "Absent" }]);
    expect(count("attendance_records", "date = '2031-05-06' AND class_id = '1' AND section = 'A'")).toBe(1);
  });

  it("API-ATT-3 a missing status defaults to Present", async () => {
    const a = await stu();
    const r = await att("1", "A", "2031-05-07", [{ studentId: a.id }]);
    expect(one("SELECT status FROM attendance_entries WHERE attendance_record_id = ? AND student_id = ?", r.json.id, a.id).status).toBe("Present");
  });

  it("API-ATT-4 a teacher can mark only assigned classes (403 otherwise) and is recorded as marked_by", async () => {
    const t = await makeTeacher({ classes: ["2"] });
    const s = await stu({ class: "2", section: "A" });
    expect((await att("1", "A", "2031-05-08", [], { teacherId: t.id })).status).toBe(403);
    const ok = await att("2", "A", "2031-05-08", [{ studentId: s.id, status: "Present" }], { teacherId: t.id });
    expect(ok.status).toBe(200);
    expect(one("SELECT marked_by FROM attendance_records WHERE id = ?", ok.json.id).marked_by).toBe(t.name);
  });

  it("API-ATT-5 GET with teacherId: other classes -> 403; no class filter -> only assigned classes", async () => {
    const t = await makeTeacher({ classes: ["2"] });
    expect((await get(`/api/super-admin/attendance?class=1&teacherId=${t.id}`)).status).toBe(403);
    const r = await get(`/api/super-admin/attendance?teacherId=${t.id}`);
    expect(r.json.records.every((x: any) => x.class_id === "2")).toBe(true);
  });

  it("API-ATT-6 parent view (studentId): only that child's entry is returned, never classmates", async () => {
    const mine = await stu(), other = await stu();
    await att("1", "A", "2031-05-09", [{ studentId: mine.id, status: "Present" }, { studentId: other.id, status: "Absent" }]);
    const r = await get(`/api/super-admin/attendance?studentId=${mine.id}&date=2031-05-09`);
    expect(r.json.records).toHaveLength(1);
    expect(r.json.records[0].entries.map((e: any) => e.studentId)).toEqual([mine.id]);
  });

  it("API-ATT-7 the same student can be saved twice in one day", async () => {
    const a = await stu();
    const r = await att("1", "A", "2031-05-10", [{ studentId: a.id, status: "Present" }, { studentId: a.id, status: "Absent" }]);
    expect(r.status).toBeGreaterThanOrEqual(400);   // expected: refused; today: two entries for one student
  });

  it("API-ATT-8 attendance for a student who is not in that class/section is refused", async () => {
    const a = await stu({ class: "1", section: "A" });
    const r = await att("2", "B", "2031-05-11", [{ studentId: a.id, status: "Present" }]);
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it("API-ATT-9 an unknown status value is refused", async () => {
    const a = await stu();
    const r = await att("1", "A", "2031-05-12", [{ studentId: a.id, status: "Banana" }]);
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it("API-ATT-10 an unknown class id fails with a clear 4xx, not a raw database error", async () => {
    const r = await att("no-such-class", "A", "2031-05-13", []);
    expect(r.status).toBeLessThan(500);
  });
});
