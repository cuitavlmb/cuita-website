import { post, get, put, del } from "./api";
import { PREFIX } from "./env";
import { db } from "./db";

let seq = 0;
// A name the UI accepts: the name fields keep letters and spaces only, so no digits or underscores
export const uiName = (label = "") => { let n = Date.now() + seq++, t = ""; while (n > 0) { t += String.fromCharCode(97 + (n % 26)); n = Math.floor(n / 26); } return `ZZTEST ${label} ${t}`.trim(); };
export const uniq = (label = "") => `${PREFIX}_${label}${Date.now().toString(36)}${(seq++).toString(36)}`.slice(0, 40);
// Unique 10-digit phone number that will not clash with real data
export const phone = () => `9${String(Date.now()).slice(-6)}${String(seq++).padStart(3, "0")}`.slice(0, 10);

export interface MadeStudent { id: number; studentId: string; name: string; fatherPhone: string }

export async function makeStudent(over: Record<string, unknown> = {}): Promise<MadeStudent> {
  const name = (over.name as string) || uniq("Stu");
  const fatherPhone = (over.fatherPhone as string) || phone();
  const r = await post("/api/super-admin/students", {
    name, class: "1", section: "A", fatherName: `${PREFIX} Father`, motherName: `${PREFIX} Mother`, fatherPhone, motherPhone: "",
    dob: "2019-05-04", gender: "Female", ...over,
  });
  if (r.status !== 200) throw new Error(`makeStudent failed: ${r.status} ${r.text}`);
  return { id: r.json.id, studentId: r.json.studentId, name, fatherPhone };
}

export async function makeTeacher(over: Record<string, unknown> = {}) {
  const name = (over.name as string) || uniq("Tch");
  for (const ct of ((over.classTeacherFor as { classId: string; section: string }[]) || [])) {
    db().prepare("DELETE FROM class_teacher WHERE class_id = ? AND section = ?").run(ct.classId, ct.section);
  }
  const r = await post("/api/super-admin/teachers", { name, subjects: ["English"], classes: ["1"], phone: phone(), email: "t@example.com", ...over });
  if (r.status !== 200) throw new Error(`makeTeacher failed: ${r.status} ${r.text}`);
  return { id: r.json.id as number, teacherId: r.json.teacherId as string, name };
}

export async function makeStaff(over: Record<string, unknown> = {}) {
  const name = (over.name as string) || uniq("Stf");
  const r = await post("/api/super-admin/staff", { name, role: "Driver", phone: phone(), salary: 20000, ...over });
  if (r.status !== 200) throw new Error(`makeStaff failed: ${r.status} ${r.text}`);
  return { id: r.json.id as number, staffId: r.json.staffId as string, name };
}

export async function makeTimetable(over: Record<string, unknown> = {}) {
  const r = await post("/api/super-admin/exam-timetables", {
    examName: "FA-1", scope: "class", classNum: "1", startDate: "2031-06-01", endDate: "2031-06-05",
    entries: [{ subject: "English", date: "2031-06-01", startTime: "10:00", endTime: "12:00", maxMarks: 15 }], ...over,
  });
  if (r.status !== 200) throw new Error(`makeTimetable failed: ${r.status} ${r.text}`);
  return r.json.id as number;
}

// A parent login for a phone number (via the student's password endpoint) -> { username, password }
export async function makeParentLogin(studentId: number) {
  const r = await post(`/api/super-admin/students/${studentId}/password`);
  if (r.status !== 200) throw new Error(`password failed: ${r.status} ${r.text}`);
  return r.json as { username?: string; password?: string; phone?: string };
}

// Remove everything the tests created, in foreign-key order. Safe to call repeatedly.
export function cleanupTestData() {
  const d = db();
  const stu = d.prepare(`SELECT id FROM students WHERE name LIKE '${PREFIX}%' OR name LIKE 'ZZTEST%'`).all() as { id: number }[];
  const ids = stu.map(s => s.id);
  if (ids.length) {
    const q = ids.join(",");
    d.exec(`
      DELETE FROM parent_subject_marks WHERE exam_mark_id IN (SELECT id FROM parent_exam_marks WHERE student_id IN (${q}));
      DELETE FROM parent_exam_marks WHERE student_id IN (${q});
      DELETE FROM subject_marks WHERE exam_mark_id IN (SELECT id FROM student_exam_marks WHERE student_id IN (${q}));
      DELETE FROM student_exam_marks WHERE student_id IN (${q});
      DELETE FROM attendance_entries WHERE student_id IN (${q});
      DELETE FROM fee_collections WHERE student_id IN (${q});
      DELETE FROM student_custom_fees WHERE student_id IN (${q});
      DELETE FROM student_report_extras WHERE student_id IN (${q});
      DELETE FROM parent_messages WHERE student_id IN (${q});
      DELETE FROM edit_history WHERE entity_type='student' AND entity_id IN (${q});
      DELETE FROM parent_logins WHERE username IN (SELECT father_phone FROM students WHERE id IN (${q}));
      DELETE FROM students WHERE id IN (${q});
    `);
  }
  // salary payments and the expenditures they created, reminders and their alerts made by the tests
  d.exec(`
    DELETE FROM expenditure_records WHERE id IN (SELECT expenditure_id FROM salary_payments WHERE name LIKE '${PREFIX}%' OR name LIKE 'ZZTEST%');
    DELETE FROM salary_payments WHERE name LIKE '${PREFIX}%' OR name LIKE 'ZZTEST%';
    DELETE FROM staff_notifications WHERE reminder_id IN (SELECT id FROM expense_reminders WHERE description LIKE '${PREFIX}%');
    DELETE FROM expense_reminders WHERE description LIKE '${PREFIX}%';
  `);
  d.exec(`DELETE FROM teachers WHERE name LIKE '${PREFIX}%' OR name LIKE 'ZZTEST%'`);
  d.exec(`DELETE FROM staff WHERE name LIKE '${PREFIX}%' OR name LIKE 'ZZTEST%'`);
}

export { get, post, put, del };
