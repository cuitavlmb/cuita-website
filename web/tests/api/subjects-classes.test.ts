import { describe, it, expect, afterAll } from "vitest";
import { get, post, put, patch, del } from "../helpers/api";
import { makeStudent, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, all, count } from "../helpers/db";

const createdClasses: string[] = [];
afterAll(async () => {
  cleanupTestData();
  for (const id of createdClasses) await del("/api/super-admin/classes", { id });
});

async function newClass(sections = ["A", "B"]) {
  const name = uniq("Class").replace(/_/g, " ");
  const r = await post("/api/super-admin/classes", { name, sections });
  expect(r.status).toBe(200);
  createdClasses.push(r.json.id);
  return { id: r.json.id as string, name };
}

describe("API-SUB subjects (class subjects, grade flag, oral flag)", () => {
  it("API-SUB-1 add a subject to a class and read it back with flags", async () => {
    const c = await newClass();
    const subj = uniq("Subj");
    const r = await post("/api/super-admin/subjects", { classId: c.id, subjectName: subj, maxMarks: 100, isGradeSubject: false, hasOral: true });
    expect(r.status).toBe(200);
    const list = await get("/api/super-admin/subjects");
    const row = list.json.subjects.find((s: any) => s.class_id === c.id && s.subject_name === subj);
    expect(row).toMatchObject({ max_marks: 100, is_grade_subject: 0, has_oral: 1 });
  });

  it("API-SUB-2 a grade-based subject can never have oral (flag forced off)", async () => {
    const c = await newClass();
    const subj = uniq("Grade");
    await post("/api/super-admin/subjects", { classId: c.id, subjectName: subj, isGradeSubject: true, hasOral: true });
    expect(one("SELECT is_grade_subject, has_oral FROM class_subjects WHERE class_id = ? AND subject_name = ?", c.id, subj)).toEqual({ is_grade_subject: 1, has_oral: 0 });
  });

  it("API-SUB-3 adding the same subject twice updates it instead of duplicating", async () => {
    const c = await newClass();
    const subj = uniq("Twice");
    await post("/api/super-admin/subjects", { classId: c.id, subjectName: subj, maxMarks: 50 });
    await post("/api/super-admin/subjects", { classId: c.id, subjectName: subj, maxMarks: 80 });
    expect(all("SELECT max_marks FROM class_subjects WHERE class_id = ? AND subject_name = ?", c.id, subj)).toEqual([{ max_marks: 80 }]);
  });

  it("API-SUB-4 classId and subjectName are required", async () => {
    expect((await post("/api/super-admin/subjects", { subjectName: "x" })).status).toBe(400);
    expect((await post("/api/super-admin/subjects", { classId: "1" })).status).toBe(400);
  });

  it("API-SUB-5 PUT renames a subject in every class and sets the Oral flag everywhere", async () => {
    const a = await newClass(), b = await newClass();
    const oldName = uniq("Old"), newName = uniq("New");
    for (const c of [a, b]) await post("/api/super-admin/subjects", { classId: c.id, subjectName: oldName });
    const r = await put("/api/super-admin/subjects", { oldName, newName, isGradeSubject: false, hasOral: true });
    expect(r.status).toBe(200);
    expect(all("SELECT class_id, has_oral FROM class_subjects WHERE subject_name = ? ORDER BY class_id", newName)).toHaveLength(2);
    expect(count("class_subjects", "subject_name = ?", oldName)).toBe(0);
    expect(all("SELECT has_oral FROM class_subjects WHERE subject_name = ?", newName).every((x: any) => x.has_oral === 1)).toBe(true);
  });

  it("API-SUB-6 PUT making a subject grade-based also clears Oral", async () => {
    const c = await newClass();
    const name = uniq("ToGrade");
    await post("/api/super-admin/subjects", { classId: c.id, subjectName: name, hasOral: true });
    await put("/api/super-admin/subjects", { oldName: name, newName: name, isGradeSubject: true, hasOral: true });
    expect(one("SELECT is_grade_subject, has_oral FROM class_subjects WHERE subject_name = ?", name)).toEqual({ is_grade_subject: 1, has_oral: 0 });
  });

  it("API-SUB-7 PUT needs both names", async () => {
    expect((await put("/api/super-admin/subjects", { oldName: "x" })).status).toBe(400);
  });

  it("API-SUB-8 PATCH changes max marks / grade flag for one class only", async () => {
    const a = await newClass(), b = await newClass();
    const name = uniq("Patch");
    for (const c of [a, b]) await post("/api/super-admin/subjects", { classId: c.id, subjectName: name, maxMarks: 100 });
    await patch("/api/super-admin/subjects", { classId: a.id, subjectName: name, maxMarks: 40, isGradeSubject: true });
    expect(one("SELECT max_marks, is_grade_subject FROM class_subjects WHERE class_id = ? AND subject_name = ?", a.id, name)).toEqual({ max_marks: 40, is_grade_subject: 1 });
    expect(one("SELECT max_marks, is_grade_subject FROM class_subjects WHERE class_id = ? AND subject_name = ?", b.id, name)).toEqual({ max_marks: 100, is_grade_subject: 0 });
    expect((await patch("/api/super-admin/subjects", { subjectName: name })).status).toBe(400);
  });

  it("API-SUB-9 DELETE removes the subject from that class only", async () => {
    const a = await newClass(), b = await newClass();
    const name = uniq("Del");
    for (const c of [a, b]) await post("/api/super-admin/subjects", { classId: c.id, subjectName: name });
    expect((await del("/api/super-admin/subjects", { classId: a.id, subjectName: name })).status).toBe(200);
    expect(count("class_subjects", "subject_name = ?", name)).toBe(1);
    expect((await del("/api/super-admin/subjects", { classId: a.id })).status).toBe(400);
  });

  it("API-SUB-10 the seeded languages have Oral = Yes, others No (initial setup)", async () => {
    const rows = all("SELECT DISTINCT subject_name, has_oral FROM class_subjects WHERE class_id = '1'");
    const oral = Object.fromEntries(rows.map((r: any) => [r.subject_name, r.has_oral]));
    for (const lang of ["English", "Hindi", "Kannada"]) expect(oral[lang]).toBe(1);
    expect(oral["Maths"]).toBe(0);
  });
});

describe("API-CLS classes", () => {
  it("API-CLS-1 create a class: slug id, sections stored, blank fee rows seeded for Regular + New Admission", async () => {
    const c = await newClass(["A", "B", "C"]);
    const row = one("SELECT name, sections FROM class_structure WHERE id = ?", c.id);
    expect(JSON.parse(row.sections)).toEqual(["A", "B", "C"]);
    expect(count("class_fee_structure", "class = ?", c.id)).toBeGreaterThanOrEqual(2);
    expect((await get("/api/super-admin/classes")).json.classes.some((x: any) => x.id === c.id)).toBe(true);
  });

  it("API-CLS-2 name and at least one section are required; duplicate sections collapse", async () => {
    expect((await post("/api/super-admin/classes", { name: "  ", sections: ["A"] })).status).toBe(400);
    expect((await post("/api/super-admin/classes", { name: uniq("NoSec"), sections: [] })).status).toBe(400);
    const c = await newClass(["A", "A", " A "]);
    expect(JSON.parse(one("SELECT sections FROM class_structure WHERE id = ?", c.id).sections)).toEqual(["A"]);
  });

  it("API-CLS-3 update: rename and add a section; unknown id -> 404", async () => {
    const c = await newClass(["A"]);
    const r = await post("/api/super-admin/classes", { id: c.id, name: c.name + " X", sections: ["A", "B"] });
    expect(r.status).toBe(200);
    expect(JSON.parse(one("SELECT sections FROM class_structure WHERE id = ?", c.id).sections)).toEqual(["A", "B"]);
    expect((await post("/api/super-admin/classes", { id: "no-such-class", name: "x", sections: ["A"] })).status).toBe(404);
  });

  it("API-CLS-4 a section that still has students cannot be removed", async () => {
    const c = await newClass(["A", "B"]);
    await makeStudent({ class: c.id, section: "B" });
    const r = await post("/api/super-admin/classes", { id: c.id, name: c.name, sections: ["A"] });
    expect(r.status).toBe(400);
    expect(r.json.error).toMatch(/Cannot remove section "B"/);
  });

  it("API-CLS-5 a class with students cannot be deleted; an empty class can (config rows go with it)", async () => {
    const c = await newClass();
    const s = await makeStudent({ class: c.id, section: "A" });
    const refused = await del("/api/super-admin/classes", { id: c.id });
    expect(refused.status).toBe(400);
    expect(refused.json.error).toMatch(/student\(s\) are enrolled/);
    cleanupTestData();
    const ok = await del("/api/super-admin/classes", { id: c.id });
    expect(ok.status).toBe(200);
    expect(count("class_structure", "id = ?", c.id)).toBe(0);
    expect(count("class_fee_structure", "class = ?", c.id)).toBe(0);
    void s;
  });

  it("API-CLS-6 delete without an id -> 400", async () => {
    expect((await del("/api/super-admin/classes", {})).status).toBe(400);
  });
});
