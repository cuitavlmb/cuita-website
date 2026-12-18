import { describe, it, expect, afterAll } from "vitest";
import { get, post, put, patch, del } from "../helpers/api";
import { makeStudent, uniq, phone, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";

afterAll(() => cleanupTestData());

describe("API-STU students", () => {
  it("API-STU-1 create returns id + STU-xxxxx student id, and the row exists in the database", async () => {
    const name = uniq("Create");
    const r = await post("/api/super-admin/students", { name, class: "1", section: "A", fatherName: "F", fatherPhone: phone() });
    expect(r.status).toBe(200);
    expect(r.json.studentId).toBe(`STU-${String(r.json.id).padStart(5, "0")}`);
    const row = one("SELECT name, class, section, school, student_type, is_active FROM students WHERE id = ?", r.json.id);
    expect(row).toMatchObject({ name, class: "1", section: "A", school: "CUITA School", student_type: "Regular", is_active: 1 });
  });

  it("API-STU-2 every field round-trips (create -> GET -> database)", async () => {
    const s = await makeStudent({
      rollNo: "R-77", regNo: "REG-9", dob: "2018-12-31", age: 7, gender: "Male", aadhaar: "123412341234", pincode: "000000", caste: "Gen",
      village: "Town", taluk: "Taluk", city: "District", tuitionFee: 12000, tuitionFeeDiscount: 1000, vanFee: 600,
      hostelFee: 5000, hasHostel: true, hasTransport: false, isRTO: true, satsNumber: "SATS-1", hasNavodaya: true, admissionNumber: uniq("ADM"),
      customFees: [{ name: "Trip", amount: 250, discount: 50 }],
    });
    const g = await get(`/api/super-admin/students/${s.id}`);
    expect(g.status).toBe(200);
    expect(g.json.student).toMatchObject({
      roll_no: "R-77", reg_no: "REG-9", dob: "2018-12-31", gender: "Male", aadhaar: "123412341234", pincode: "000000", village: "Town",
      tuition_fee: 12000, tuition_fee_discount: 1000, van_fee: 600, hostel_fee: 5000, has_hostel: 1, is_rto: 1, sats_number: "SATS-1", has_navodaya: 1,
    });
    expect(g.json.student.custom_fees).toHaveLength(1);
    expect(g.json.student.custom_fees[0]).toMatchObject({ name: "Trip", amount: 250, discount: 50 });
    expect(Array.isArray(g.json.student.edit_history)).toBe(true);
  });

  it("API-STU-2b PEN number and Other details: saved, cleaned (digits only, at most 11; text at most 500), kept when a later save does not send them", async () => {
    const s = await makeStudent();
    const full = async () => ({ ...(await get(`/api/super-admin/students/${s.id}`)).json.student });
    // the PUT takes the same camel-case body the screens send; start from what the student already has
    const body = { name: s.name, class: "1", section: "A", dob: "2018-01-01", gender: "Male", fatherName: "F", fatherPhone: phone() };
    expect((await put(`/api/super-admin/students/${s.id}`, { ...body, penNumber: "12-34 56789012345", otherDetails: "  Needs front seat\r\nAllergic to dust  " })).status).toBe(200);
    expect(one("SELECT pen_number, other_details FROM students WHERE id = ?", s.id)).toMatchObject({ pen_number: "12345678901", other_details: "Needs front seat\nAllergic to dust" });
    expect((await full()).pen_number).toBe("12345678901");
    // a save that does not carry them (another screen) keeps them
    expect((await put(`/api/super-admin/students/${s.id}`, body)).status).toBe(200);
    expect(one("SELECT pen_number, other_details FROM students WHERE id = ?", s.id)).toMatchObject({ pen_number: "12345678901", other_details: "Needs front seat\nAllergic to dust" });
    // too long: capped
    expect((await put(`/api/super-admin/students/${s.id}`, { ...body, otherDetails: "x".repeat(900) })).status).toBe(200);
    expect(String(one("SELECT other_details FROM students WHERE id = ?", s.id)?.other_details).length).toBe(500);
    // an empty value clears them
    expect((await put(`/api/super-admin/students/${s.id}`, { ...body, penNumber: "", otherDetails: "" })).status).toBe(200);
    expect(one("SELECT pen_number, other_details FROM students WHERE id = ?", s.id)).toMatchObject({ pen_number: null, other_details: null });
    // a new student can be created with them
    const created = await post("/api/super-admin/students", { name: uniq("PenStu"), class: "1", section: "A", penNumber: "98765432109x", otherDetails: "Scholarship" });
    expect(created.status).toBe(200);
    expect(one("SELECT pen_number, other_details FROM students WHERE id = ?", created.json.id)).toMatchObject({ pen_number: "98765432109", other_details: "Scholarship" });
  });

  it("API-STU-3 duplicate admission number -> 409 with a readable message", async () => {
    const adm = uniq("DUP");
    await makeStudent({ admissionNumber: adm });
    const r = await post("/api/super-admin/students", { name: uniq("Dup2"), class: "1", section: "A", admissionNumber: adm });
    expect(r.status).toBe(409);
    expect(r.json.error).toMatch(/Admission Number already exists/);
  });

  it("API-STU-4 missing name is rejected without a raw database error", async () => {
    const r = await post("/api/super-admin/students", { class: "1", section: "A" });
    // Expected: a 400 with a clear message. Today the NOT NULL constraint surfaces as a 500 with SQL text.
    expect(r.status).toBe(400);
  });

  it("API-STU-5 list filters by class, section and status", async () => {
    const a = await makeStudent({ section: "A" });
    const all = await get("/api/super-admin/students?class=1&section=A");
    expect(all.json.students.some((s: any) => s.id === a.id)).toBe(true);
    const wrong = await get("/api/super-admin/students?class=1&section=B");
    expect(wrong.json.students.some((s: any) => s.id === a.id)).toBe(false);
    const inactive = await get("/api/super-admin/students?status=inactive");
    expect(inactive.json.students.some((s: any) => s.id === a.id)).toBe(false);
  });

  it("API-STU-6 list returns parsed arrays (not JSON strings) for custom_fees / edit_history", async () => {
    await makeStudent({ customFees: [{ name: "X", amount: 1, discount: 0 }] });
    const r = await get("/api/super-admin/students");
    for (const s of r.json.students) {
      expect(Array.isArray(s.custom_fees)).toBe(true);
      expect(Array.isArray(s.edit_history)).toBe(true);
    }
  });

  it("API-STU-7 PUT updates fields, replaces custom fees and records history", async () => {
    const s = await makeStudent({ customFees: [{ name: "Old", amount: 10, discount: 0 }] });
    const r = await put(`/api/super-admin/students/${s.id}`, {
      name: s.name + " Edited", class: "2", section: "B", dob: "2019-05-04", tuitionFee: 9999, fatherPhone: s.fatherPhone,
      customFees: [{ name: "New", amount: 20, discount: 5 }], changes: "Changed tuition", editedBy: "Tester",
    });
    expect(r.status).toBe(200);
    const row = one("SELECT name, class, section, tuition_fee, last_edited_by FROM students WHERE id = ?", s.id);
    expect(row).toMatchObject({ name: s.name + " Edited", class: "2", section: "B", tuition_fee: 9999, last_edited_by: "Tester" });
    expect(count("student_custom_fees", "student_id = ?", s.id)).toBe(1);
    expect(one("SELECT name FROM student_custom_fees WHERE student_id = ?", s.id).name).toBe("New");
    expect(count("edit_history", "entity_type='student' AND entity_id = ?", s.id)).toBe(1);
  });

  it("API-STU-8 PUT without customFees leaves existing custom fees alone", async () => {
    const s = await makeStudent({ customFees: [{ name: "Keep", amount: 10, discount: 0 }] });
    await put(`/api/super-admin/students/${s.id}`, { name: s.name, class: "1", section: "A", dob: "2019-05-04" });
    expect(count("student_custom_fees", "student_id = ?", s.id)).toBe(1);
  });

  it("API-STU-8b the admission number set on an existing student is saved, kept by later saves, and can be cleared", async () => {
    const s = await makeStudent();
    const adm = uniq("ADM");
    const body = { name: s.name, class: "1", section: "A", dob: "2019-05-04", fatherName: "F", fatherPhone: s.fatherPhone };
    expect((await put(`/api/super-admin/students/${s.id}`, { ...body, admissionNumber: adm })).status).toBe(200);
    expect(one<{ admission_number: string }>("SELECT admission_number FROM students WHERE id = ?", s.id)?.admission_number).toBe(adm);
    // a later save that does not mention it (a fee edit, say) must not wipe it
    expect((await put(`/api/super-admin/students/${s.id}`, body)).status).toBe(200);
    expect(one<{ admission_number: string }>("SELECT admission_number FROM students WHERE id = ?", s.id)?.admission_number).toBe(adm);
    // the lists the parent portal and other screens read show it
    const list = (await get("/api/super-admin/students")).json as any;
    const row = (list.students as any[]).find(x => x.id === s.id);
    expect(row.admission_number ?? row.admissionNumber).toBe(adm);
    // emptying the box clears it
    expect((await put(`/api/super-admin/students/${s.id}`, { ...body, admissionNumber: "" })).status).toBe(200);
    expect(one<{ admission_number: string | null }>("SELECT admission_number FROM students WHERE id = ?", s.id)?.admission_number ?? null).toBeNull();
  });

  it("API-STU-9 GET unknown id -> 404", async () => {
    const r = await get("/api/super-admin/students/99999999");
    expect(r.status).toBe(404);
  });

  it("API-STU-10 deactivate / reactivate (PATCH) writes history and hides from the active list", async () => {
    const s = await makeStudent();
    expect((await patch(`/api/super-admin/students/${s.id}`, { isActive: false, editedBy: "T" })).status).toBe(200);
    expect(one("SELECT is_active FROM students WHERE id = ?", s.id).is_active).toBe(0);
    const active = await get("/api/super-admin/students");
    expect(active.json.students.some((x: any) => x.id === s.id)).toBe(false);
    const inactive = await get("/api/super-admin/students?status=inactive");
    expect(inactive.json.students.some((x: any) => x.id === s.id)).toBe(true);
    await patch(`/api/super-admin/students/${s.id}`, { isActive: true });
    expect(one("SELECT is_active FROM students WHERE id = ?", s.id).is_active).toBe(1);
    expect(count("edit_history", "entity_type='student' AND entity_id = ?", s.id)).toBe(2);
  });

  it("API-STU-11 permanent delete is refused while active (400), allowed when inactive, and removes fees/history", async () => {
    const s = await makeStudent({ customFees: [{ name: "C", amount: 1, discount: 0 }] });
    const refused = await del(`/api/super-admin/students/${s.id}`);
    expect(refused.status).toBe(400);
    expect(count("students", "id = ?", s.id)).toBe(1);
    await patch(`/api/super-admin/students/${s.id}`, { isActive: false });
    const ok = await del(`/api/super-admin/students/${s.id}`);
    expect(ok.status).toBe(200);
    expect(count("students", "id = ?", s.id)).toBe(0);
    expect(count("student_custom_fees", "student_id = ?", s.id)).toBe(0);
  });

  it("API-STU-12 permanent delete of an unknown id -> 404", async () => {
    expect((await del("/api/super-admin/students/99999999")).status).toBe(404);
  });

  it("API-STU-13 permanent delete is blocked (not a crash) when attendance or marks exist", async () => {
    const s = await makeStudent();
    await post("/api/super-admin/attendance", { date: "2031-03-03", classId: "1", section: "A", entries: [{ studentId: s.id, status: "Present" }] });
    await patch(`/api/super-admin/students/${s.id}`, { isActive: false });
    const r = await del(`/api/super-admin/students/${s.id}`);
    // Expected: a clear message (409/400). Today: raw "FOREIGN KEY constraint failed" with status 500.
    expect(r.status).toBeLessThan(500);
  });

  it("API-STU-14 parent password: created once, format phone@xxxxx, parent_logins row, no phone -> 400", async () => {
    const s = await makeStudent();
    const r = await post(`/api/super-admin/students/${s.id}/password`);
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).toContain(s.fatherPhone);
    expect(count("parent_logins", "username = ?", s.fatherPhone)).toBe(1);
    const noPhone = await makeStudent({ fatherPhone: "" });
    // a student with no father phone cannot get a login
    const r2 = await post(`/api/super-admin/students/${noPhone.id}/password`);
    expect(r2.status).toBe(400);
    expect((await post("/api/super-admin/students/99999999/password")).status).toBe(404);
  });

  it("API-STU-15 reset-academics deletes that student's marks and attendance only", async () => {
    const a = await makeStudent(), b = await makeStudent();
    for (const s of [a, b]) {
      await post("/api/super-admin/attendance", { date: "2031-04-04", classId: "1", section: "A", entries: [{ studentId: s.id, status: "Present" }] });
    }
    await post(`/api/super-admin/students/${a.id}/reset-academics`);
    expect(count("attendance_entries", "student_id = ?", a.id)).toBe(0);
    expect(count("attendance_entries", "student_id = ?", b.id)).toBe(1);
  });

  it("API-STU-16 SQL-injection text in filters and fields is treated as data", async () => {
    const evil = "x' OR '1'='1";
    const r = await get(`/api/super-admin/students?class=${encodeURIComponent(evil)}`);
    expect(r.status).toBe(200);
    expect(r.json.students).toEqual([]);
    const s = await makeStudent({ name: `${uniq("Inj")}'); DROP TABLE students; --` });
    expect(one("SELECT name FROM students WHERE id = ?", s.id).name).toContain("DROP TABLE");
    expect(count("students")).toBeGreaterThan(0);
  });

  it("API-STU-17 Unicode (Kannada, Hindi, emoji) names are stored and returned exactly", async () => {
    const name = `${uniq("U")} ಕನ್ನಡ हिंदी 😀`;
    const s = await makeStudent({ name });
    const g = await get(`/api/super-admin/students/${s.id}`);
    expect(g.json.student.name).toBe(name);
  });
});
