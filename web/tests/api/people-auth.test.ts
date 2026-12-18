import { describe, it, expect, afterAll } from "vitest";
import { get, post, put, del, cookieOf } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, phone, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";

afterAll(() => cleanupTestData());

describe("API-TCH teachers", () => {
  it("API-TCH-1 create: TCH-xxxxx id, subjects/classes/class-teacher stored", async () => {
    const name = uniq("Tch");
    // a class of its own: the school's real class 1-A may already have a class teacher (a section can only have one)
    const cls = await post("/api/super-admin/classes", { name: uniq("TchClass").replace(/_/g, " "), sections: ["A"] });
    expect(cls.status).toBe(200);
    const r = await post("/api/super-admin/teachers", {
      name, subjects: ["English", "Hindi"], classes: ["1", cls.json.id], classTeacherFor: [{ classId: cls.json.id, section: "A" }],
      phone: phone(), email: "a@b.co", qualification: "B.Ed", experience: 4, salary: 20000,
    });
    expect(r.status).toBe(200);
    expect(r.json.teacherId).toBe(`TCH-${String(r.json.id).padStart(5, "0")}`);
    expect(one("SELECT subject, qualification, experience, salary FROM teachers WHERE id = ?", r.json.id)).toEqual({ subject: "English, Hindi", qualification: "B.Ed", experience: 4, salary: 20000 });
    expect(count("teacher_subjects", "teacher_id = ?", r.json.id)).toBe(2);
    expect(count("teacher_classes", "teacher_id = ?", r.json.id)).toBe(2);
    expect(count("class_teacher", "teacher_id = ? AND class_id = ? AND section = 'A'", r.json.id, cls.json.id)).toBe(1);
    await del("/api/super-admin/teachers/" + r.json.id);
    await del("/api/super-admin/classes", { id: cls.json.id });
  });

  it("API-TCH-2 list returns parsed classes/subjects/class_teacher_for arrays", async () => {
    const t = await makeTeacher({ classes: ["3"], subjects: ["Maths"], classTeacherFor: [{ classId: "3", section: "A" }] });
    const list = await get("/api/super-admin/teachers");
    const row = list.json.teachers.find((x: any) => x.id === t.id);
    expect(row.subjects).toEqual(["Maths"]);
    expect(JSON.stringify(row.classes)).toContain("3");
    expect(row.class_teacher_for.length).toBe(1);
    expect(row.has_login === 0 || row.has_login === false).toBe(true);
  });

  it("API-TCH-3 PUT replaces subjects, classes and class-teacher assignments and records history", async () => {
    const t = await makeTeacher({ classes: ["1"], subjects: ["English"] });
    const r = await put(`/api/super-admin/teachers/${t.id}`, {
      name: t.name, subjects: ["Science"], classes: ["4", "5"], classTeacherFor: [{ classId: "4", section: "A" }],
      joiningDate: "2024-06-01", changes: "Subject English -> Science", editedBy: "T",
    });
    expect(r.status).toBe(200);
    expect(one("SELECT subject FROM teachers WHERE id = ?", t.id).subject).toBe("Science");
    expect(count("teacher_classes", "teacher_id = ?", t.id)).toBe(2);
    expect(count("teacher_classes", "teacher_id = ? AND class_id = '1'", t.id)).toBe(0);
    expect(count("edit_history", "entity_type='teacher' AND entity_id = ?", t.id)).toBe(1);
  });

  it("API-TCH-4 the same class + section can only have one class teacher", async () => {
    const a = await makeTeacher({ classTeacherFor: [{ classId: "5", section: "A" }] });
    const b = await post("/api/super-admin/teachers", { name: uniq("Tch2"), subjects: ["English"], classes: ["5"], classTeacherFor: [{ classId: "5", section: "A" }] });
    // Expected: refused (409/400). Today the API allows two class teachers; only the UI warns.
    expect(b.status).toBeGreaterThanOrEqual(400);
    void a;
  });

  it("API-TCH-5 delete removes the teacher and cascades logins and joins", async () => {
    const t = await makeTeacher();
    await post(`/api/super-admin/teachers/${t.id}/password`);
    expect(count("teacher_logins", "teacher_id = ?", t.id)).toBe(1);
    expect((await del(`/api/super-admin/teachers/${t.id}`)).status).toBe(200);
    expect(count("teachers", "id = ?", t.id)).toBe(0);
    expect(count("teacher_logins", "teacher_id = ?", t.id)).toBe(0);
    expect(count("teacher_classes", "teacher_id = ?", t.id)).toBe(0);
  });

  it("API-TCH-6 teacher name is required", async () => {
    const r = await post("/api/super-admin/teachers", { subjects: ["English"] });
    expect(r.status).toBe(400);
  });

  it("API-TCH-7 a teacher's students are limited to assigned classes (teacher/students)", async () => {
    const t = await makeTeacher({ classes: ["2"], subjects: ["Maths"] });
    const mine = await makeStudent({ class: "2", section: "A" });
    const other = await makeStudent({ class: "1", section: "A" });
    const r = await get(`/api/teacher/students?teacherId=${t.id}`);
    expect(r.status).toBe(200);
    const ids = r.json.students.map((s: any) => s.id);
    expect(ids).toContain(mine.id);
    expect(ids).not.toContain(other.id);
    expect(r.json.assignedClasses).toContain("2");
    expect((await get(`/api/teacher/students?teacherId=${t.id}&class=1`)).status).toBe(403);
  });
});

describe("API-STF staff", () => {
  it("API-STF-1 create: STF-xxxxx id; an Accountant also gets a login automatically", async () => {
    const acct = await post("/api/super-admin/staff", { name: uniq("Acct"), role: "Accountant", phone: phone(), salary: 15000 });
    expect(acct.status).toBe(200);
    expect(acct.json.staffId).toBe(`STF-${String(acct.json.id).padStart(5, "0")}`);
    expect(count("admin_logins", "staff_id = ?", acct.json.id)).toBe(1);
    const driver = await post("/api/super-admin/staff", { name: uniq("Drv"), role: "Driver", phone: phone() });
    expect(count("admin_logins", "staff_id = ?", driver.json.id)).toBe(0);
  });

  it("API-STF-2 changing role away from Accountant deactivates the login; to Accountant provisions one", async () => {
    const s = await post("/api/super-admin/staff", { name: uniq("Role"), role: "Driver", phone: phone() });
    const id = s.json.id;
    await put(`/api/super-admin/staff/${id}`, { name: "ZZ_TEST role", role: "Accountant", phone: phone(), joiningDate: "2024-01-01" });
    expect(count("admin_logins", "staff_id = ?", id)).toBe(1);
    await put(`/api/super-admin/staff/${id}`, { name: "ZZ_TEST role", role: "Driver", phone: phone(), joiningDate: "2024-01-01" });
    const row = one("SELECT is_active FROM admin_logins WHERE staff_id = ?", id);
    expect(!row || row.is_active === 0).toBe(true);
  });

  it("API-STF-3 password generation is for accountants only (others -> 400)", async () => {
    const d = await post("/api/super-admin/staff", { name: uniq("Cook"), role: "Cook", phone: phone() });
    expect((await post(`/api/super-admin/staff/${d.json.id}/password`)).status).toBe(400);
    const a = await post("/api/super-admin/staff", { name: uniq("Acc"), role: "Accountant", phone: phone() });
    const p = await post(`/api/super-admin/staff/${a.json.id}/password`);
    expect(p.status).toBe(200);
    expect(p.json.password).toMatch(/^STF-\d{5}@[A-Za-z0-9]{10}$/);
  });

  it("API-STF-4 delete a staff member", async () => {
    const s = await post("/api/super-admin/staff", { name: uniq("Gone"), role: "Cook", phone: phone() });
    expect((await del(`/api/super-admin/staff/${s.json.id}`)).status).toBe(200);
    expect(count("staff", "id = ?", s.json.id)).toBe(0);
  });

  it("API-STF-5 staff roles: add, list, delete", async () => {
    const name = uniq("Role");
    expect((await post("/api/super-admin/staff-roles", { name, sort_order: 99 })).status).toBe(200);
    expect(JSON.stringify((await get("/api/super-admin/staff-roles")).json)).toContain(name);
    expect((await del("/api/super-admin/staff-roles", { name })).status).toBe(200);
    expect(JSON.stringify((await get("/api/super-admin/staff-roles")).json)).not.toContain(name);
  });
});

describe("API-AUTH logins and passwords", () => {
  it("API-AUTH-1 super admin login: right password ok, wrong/blank refused", async () => {
    expect((await post("/api/super-admin/login", { username: "superadmin", password: "admin@2026" })).status).toBe(200);
    expect((await post("/api/super-admin/login", { username: "superadmin", password: "nope" })).status).toBe(401);
    expect((await post("/api/super-admin/login", { username: "", password: "" })).status).toBeGreaterThanOrEqual(400);
    expect((await post("/api/super-admin/login", { username: "' OR 1=1 --", password: "x" })).status).toBe(401);
  });

  it("API-AUTH-2 teacher: generated password logs in; wrong password and unknown user -> 401; blank -> 400", async () => {
    const t = await makeTeacher();
    const gen = await post(`/api/super-admin/teachers/${t.id}/password`);
    expect(gen.json.password).toMatch(/^TCH-\d{5}@[A-Za-z0-9]{10}$/);
    const ok = await post("/api/teacher/login", { username: gen.json.username, password: gen.json.password });
    expect(ok.status).toBe(200);
    expect(ok.json).toMatchObject({ ok: true, teacherDbId: t.id, teacherId: t.teacherId });
    expect((await post("/api/teacher/login", { username: gen.json.username, password: "wrong" })).status).toBe(401);
    expect((await post("/api/teacher/login", { username: "TCH-NOPE", password: "x" })).status).toBe(401);
    expect((await post("/api/teacher/login", { username: "", password: "" })).status).toBe(400);
  });

  it("API-AUTH-3 teacher change-password: wrong current -> 400, too short -> 400, then the new password works", async () => {
    const t = await makeTeacher();
    const gen = await post(`/api/super-admin/teachers/${t.id}/password`);
    const login = await post("/api/teacher/login", { username: gen.json.username, password: gen.json.password });
    const me = cookieOf(login);   // the account comes from the login cookie, not from the request body
    const body = (cur: string, nw: string) => ({ currentPassword: cur, newPassword: nw });
    expect((await post("/api/teacher/change-password", body("wrong", "newpass1"), me)).status).toBe(400);
    expect((await post("/api/teacher/change-password", body(gen.json.password, "abc"), me)).status).toBe(400);
    expect((await post("/api/teacher/change-password", {}, me)).status).toBe(400);
    expect((await post("/api/teacher/change-password", body(gen.json.password, "newpass1"), me)).status).toBe(200);
    expect((await post("/api/teacher/login", { username: gen.json.username, password: "newpass1" })).status).toBe(200);
    expect((await post("/api/teacher/login", { username: gen.json.username, password: gen.json.password })).status).toBe(401);
  });

  it("API-AUTH-4 parent: generated password logs in on the web API; wrong -> 401; blank -> 400", async () => {
    const s = await makeStudent();
    const gen = await post(`/api/super-admin/students/${s.id}/password`);
    expect(gen.json.password).toMatch(new RegExp(`^${s.fatherPhone}@[A-Za-z0-9]{10}$`));
    expect((await post("/api/parent/login", { username: s.fatherPhone, password: gen.json.password })).status).toBe(200);
    expect((await post("/api/parent/login", { username: s.fatherPhone, password: "wrong" })).status).toBe(401);
    expect((await post("/api/parent/login", { username: "0000000000", password: "x" })).status).toBe(401);
    expect((await post("/api/parent/login", { username: "", password: "" })).status).toBe(400);
  });

  it("API-AUTH-5 parent change-password: wrong current refused, new one works", async () => {
    const s = await makeStudent();
    const gen = await post(`/api/super-admin/students/${s.id}/password`);
    const me = cookieOf(await post("/api/parent/login", { username: s.fatherPhone, password: gen.json.password }));
    const wrong = await post("/api/parent/change-password", { currentPassword: "nope", newPassword: "newpass1" }, me);
    expect(wrong.status).toBeGreaterThanOrEqual(400);
    const ok = await post("/api/parent/change-password", { currentPassword: gen.json.password, newPassword: "newpass1" }, me);
    expect(ok.status).toBe(200);
    const me2 = cookieOf(await post("/api/parent/login", { username: s.fatherPhone, password: "newpass1" }));
    expect(me2.cookie).toContain("sid_parent=");
    const tooShort = await post("/api/parent/change-password", { currentPassword: "newpass1", newPassword: "ab" }, me2);
    expect(tooShort.status).toBe(400);
  });

  it("API-AUTH-6 accountant: generated password logs in; wrong -> 401; change-password works", async () => {
    const a = await post("/api/super-admin/staff", { name: uniq("Acct"), role: "Accountant", phone: phone() });
    const gen = await post(`/api/super-admin/staff/${a.json.id}/password`);
    const login = await post("/api/super-admin/admin-login", { username: gen.json.username, password: gen.json.password });
    expect(login.status).toBe(200);
    expect(login.json).toMatchObject({ ok: true, role: "accountant", staffDbId: a.json.id });
    expect((await post("/api/super-admin/admin-login", { username: gen.json.username, password: "bad" })).status).toBe(401);
    const me = cookieOf(login);
    expect((await post("/api/accountant/change-password", { currentPassword: "wrong", newPassword: "abcd1234" }, me)).status).toBeGreaterThanOrEqual(400);
    const ch = await post("/api/accountant/change-password", { currentPassword: gen.json.password, newPassword: "abcd1234" }, me);
    expect(ch.status).toBe(200);
    expect((await post("/api/super-admin/admin-login", { username: gen.json.username, password: "abcd1234" })).status).toBe(200);
  });

  it("API-AUTH-7 content manager: seeded login works, wrong password refused", async () => {
    expect((await post("/api/content/login", { username: "content", password: "cms@123" })).status).toBe(200);
    expect((await post("/api/content/login", { username: "content", password: "nope" })).status).toBe(401);
  });

  it("API-AUTH-8 password hashes are bcrypt, never plain text", async () => {
    const s = await makeStudent();
    const gen = await post(`/api/super-admin/students/${s.id}/password`);
    const row = one("SELECT password_hash FROM parent_logins WHERE username = ?", s.fatherPhone);
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);
    expect(row.password_hash).not.toContain(gen.json.password);
  });
});
