// Loads, on the server, what the PDF generators need (the same data the screens hold in the browser), so the app can
// ask for a PDF with just an id. Used by the /api/pdf routes.
import { NextResponse, type NextRequest } from "next/server";
import pool from "@/lib/db";
import { academicYearLabel, RULES } from "@/config/school.config";
import { getSession } from "@/lib/auth";
import { getTeacherAssignedClasses } from "@/lib/teacherScope";
import { runMigrations } from "@/lib/migrate";
import { mapStudent, mapExamMark, mapAttendanceRecord } from "@/lib/dataMap";
import { buildReportCard, nextClassId, type CardKind, type ReportCardData, type ReportExtras } from "@/lib/reportCardData";
import type { Student } from "@/context/SuperAdminDataContext";
import { defaultExtras, schoolFromSettings, SCHOOL_SETTING_KEYS, type CertExtras } from "@/lib/certificateExtras";

export const NAVODAYA_CLASS_ID = RULES.navodayaClassId;

export async function academicYear(): Promise<string> {
  const r = await pool.query(`SELECT value FROM system_settings WHERE key='academic_year'`);
  return ((r.rows[0] as { value?: string } | undefined)?.value) || academicYearLabel();
}

export interface ClassInfo { id: string; name: string; sections: string[] }

export async function classInfos(): Promise<ClassInfo[]> {
  const rows = await pool.query(`SELECT id, name, sections FROM class_structure ORDER BY sort_order, id`);
  return (rows.rows as any[]).map(r => ({ id: String(r.id), name: String(r.name), sections: r.sections ? JSON.parse(r.sections) : [] }));
}

const STUDENT_SQL = `
  SELECT s.*,
    COALESCE(json_group_array(json_object('id',scf.id,'student_id',scf.student_id,'name',scf.name,'amount',scf.amount,'discount',scf.discount) ORDER BY scf.id) FILTER (WHERE scf.id IS NOT NULL), '[]') AS custom_fees,
    COALESCE(fc_sum.fees_paid, 0) AS fees_paid
  FROM students s
  LEFT JOIN student_custom_fees scf ON scf.student_id = s.id
  LEFT JOIN (SELECT student_id, SUM(amount) AS fees_paid FROM fee_collections GROUP BY student_id) fc_sum ON fc_sum.student_id = s.id`;

function rowToStudent(row: any): Student {
  return mapStudent({ ...row, custom_fees: row.custom_fees ? JSON.parse(row.custom_fees) : [] });
}

export async function loadStudent(id: string | number): Promise<Student | null> {
  await runMigrations();
  const r = await pool.query(`${STUDENT_SQL} WHERE s.id=$1 GROUP BY s.id, fc_sum.fees_paid`, [id]);
  return r.rows[0] ? rowToStudent(r.rows[0]) : null;
}

/** The students of one academic class and section (a Navodaya-flagged student belongs to the Navodaya class), in roll order. */
export async function loadClassStudents(classId: string, section: string): Promise<Student[]> {
  await runMigrations();
  const where = classId === NAVODAYA_CLASS_ID
    ? `WHERE s.is_active = true AND COALESCE(s.has_navodaya,0) = 1`
    : `WHERE s.is_active = true AND s.class = $1 AND s.section = $2 AND COALESCE(s.has_navodaya,0) = 0`;
  const params = classId === NAVODAYA_CLASS_ID ? [] : [classId, section];
  const r = await pool.query(`${STUDENT_SQL} ${where} GROUP BY s.id, fc_sum.fees_paid`, params);
  return (r.rows as any[]).map(rowToStudent).sort((a, b) => (a.rollNo ?? "").localeCompare(b.rollNo ?? "", undefined, { numeric: true }));
}

/** The class a student's academics belong to: Navodaya students follow the Navodaya class. */
export function academicScope(s: Student, classes: ClassInfo[]): { classId: string; section: string } {
  if (!s.hasNavodaya) return { classId: s.class, section: s.section };
  return { classId: NAVODAYA_CLASS_ID, section: classes.find(c => c.id === NAVODAYA_CLASS_ID)?.sections?.[0] ?? "A" };
}

async function marksOf(studentId: number) {
  const rows = await pool.query(`
    SELECT sem.*,
      COALESCE(json_group_array(json_object(
        'subject', sm.subject, 'maxMarks', sm.max_marks, 'obtainedMarks', sm.obtained_marks,
        'maxOral', sm.max_oral, 'maxWritten', sm.max_written, 'obtainedOral', sm.obtained_oral, 'obtainedWritten', sm.obtained_written,
        'grade', sm.grade, 'isGradeSubject', (sm.grade IS NOT NULL), 'absent', (COALESCE(sm.is_absent, 0) = 1)
      ) ORDER BY sm.subject) FILTER (WHERE sm.id IS NOT NULL), '[]') AS subject_marks
    FROM student_exam_marks sem
    LEFT JOIN subject_marks sm ON sm.exam_mark_id = sem.id
    WHERE sem.student_id = $1
    GROUP BY sem.id`, [studentId]);
  return (rows.rows as any[]).map(r => mapExamMark({ ...r, subject_marks: r.subject_marks ? JSON.parse(r.subject_marks) : [] }));
}

async function attendanceOf(studentId: number) {
  const rows = await pool.query(`
    SELECT ar.*,
      COALESCE(json_group_array(json_object('id',ae.id,'studentId',ae.student_id,'status',ae.status) ORDER BY ae.student_id) FILTER (WHERE ae.id IS NOT NULL), '[]') AS entries
    FROM attendance_records ar
    LEFT JOIN attendance_entries ae ON ae.attendance_record_id = ar.id AND ae.student_id = $1
    WHERE ar.id IN (SELECT attendance_record_id FROM attendance_entries WHERE student_id = $1)
    GROUP BY ar.id`, [studentId]);
  return (rows.rows as any[]).map(r => mapAttendanceRecord({ ...r, entries: r.entries ? JSON.parse(r.entries) : [] }));
}

async function extrasOf(studentId: number, year: string): Promise<ReportExtras> {
  const r = await pool.query(`SELECT * FROM student_report_extras WHERE student_id=$1 AND academic_year=$2`, [studentId, year]);
  const x = r.rows[0] as any;
  return x ? {
    coCurricular: x.co_curricular ?? "", cultural: x.cultural ?? "", valuesMorals: x.values_morals ?? "",
    communication: x.communication ?? "", discipline: x.discipline ?? "",
  } : {};
}

/** One student's report card, built the same way the web builds it. */
export async function reportCardFor(s: Student, kind: CardKind, year: string, classes: ClassInfo[]): Promise<ReportCardData> {
  const scope = academicScope(s, classes);
  const nextId = s.hasNavodaya ? null : nextClassId(s.class);
  const nameOf = (id: string) => classes.find(c => c.id === id)?.name ?? id;
  const subs = await pool.query(`SELECT subject_name, is_grade_subject FROM class_subjects WHERE class_id=$1 ORDER BY id`, [scope.classId]);
  const rows = subs.rows as { subject_name: string; is_grade_subject: number }[];
  return buildReportCard({
    student: s, kind, academicYear: year,
    classId: scope.classId, section: scope.section,
    classLabel: nameOf(s.class), nextClassLabel: nextId ? nameOf(nextId) : "",
    subjects: rows.map(r => r.subject_name),
    gradeSubjects: rows.filter(r => r.is_grade_subject).map(r => r.subject_name),
    examMarks: await marksOf(s.id),
    extras: await extrasOf(s.id, year),
    attendanceRecords: await attendanceOf(s.id),
  });
}

export interface TimetableRow {
  id: number; examName: string;
  entries: { subject: string; date: string; startTime: string; endTime: string; oralStartTime?: string | null; oralEndTime?: string | null; maxMarks?: number }[];
}

export async function loadTimetable(id: string | number): Promise<TimetableRow | null> {
  await runMigrations();
  const r = await pool.query(`
    SELECT et.*,
      COALESCE(json_group_array(json_object('id',ete.id,'subject',ete.subject,'date',ete.date,'startTime',ete.start_time,'endTime',ete.end_time,'oralStartTime',ete.oral_start_time,'oralEndTime',ete.oral_end_time,'maxMarks',ete.max_marks) ORDER BY ete.date) FILTER (WHERE ete.id IS NOT NULL), '[]') AS entries
    FROM exam_timetables et
    LEFT JOIN exam_timetable_entries ete ON ete.exam_timetable_id = et.id
    WHERE et.id = $1
    GROUP BY et.id`, [id]);
  const row = r.rows[0] as any;
  return row ? { id: row.id, examName: row.exam_name, entries: row.entries ? JSON.parse(row.entries) : [] } : null;
}

export const pdfResponse = (bytes: ArrayBuffer, fileName: string) =>
  new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });

/** A teacher may only get PDFs of the classes they teach; everyone else the policy lets through sees all. */
export async function teacherForbidden(req: NextRequest, classIds: string[]): Promise<NextResponse | null> {
  const sess = await getSession(req);
  if (sess?.role !== "teacher") return null;
  const mine = await getTeacherAssignedClasses(sess.teacherDbId as number);
  return classIds.every(c => mine.includes(c)) ? null : NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
}

// ── Kannada government certificates (Namune-2 and Annexure-C) ─────────────────
/** The school's own address and headmaster, as saved in Settings (system_settings keys school_village ... headmaster_name). */
export async function certificateSettings(): Promise<Record<string, string>> {
  const keys = Object.values(SCHOOL_SETTING_KEYS).map(k => `'${k}'`).join(",");
  const r = await pool.query(`SELECT key, value FROM system_settings WHERE key IN (${keys})`);
  const out: Record<string, string> = {};
  for (const row of r.rows as { key: string; value: string }[]) out[row.key] = row.value;
  return out;
}

/** What a certificate prints: typed values win, then what is saved (student, Settings), then the automatic Kannada suggestion. */
export async function certificateExtrasFor(s: Student, typed: CertExtras | null, today: Date): Promise<CertExtras> {
  const [year, classes, settings] = await Promise.all([academicYear(), classInfos(), certificateSettings()]);
  const className = classes.find(c => c.id === s.class)?.name ?? s.class ?? "";
  const defaults = defaultExtras(s, className, year, schoolFromSettings(settings), today);
  if (!typed) return defaults;
  // a typed value wins; an empty one falls back to what is saved or suggested
  const or = <T extends object>(a: T, b: T): T => {
    const out = { ...b } as Record<string, string>;
    for (const [k, v] of Object.entries(a)) if (typeof v === "string" && v) out[k] = v;
    return out as unknown as T;
  };
  return { ...typed, school: or(typed.school, defaults.school), kn: or(typed.kn, defaults.kn) };
}

// ── Teacher service / experience letter ───────────────────────────────────────
export interface LetterSource { id: number; name: string; school: string; subjects: string[]; classes: string[]; joiningDate: string }

/** The teacher with subject names and class names (not ids), as the letter needs them. */
export async function loadTeacherForLetter(id: string | number): Promise<LetterSource | null> {
  await runMigrations();
  const t = (await pool.query(`SELECT id, name, school, subject, joining_date FROM teachers WHERE id = $1`, [id])).rows[0] as any;
  if (!t) return null;
  const subs = (await pool.query(`SELECT subject_name FROM teacher_subjects WHERE teacher_id = $1 ORDER BY subject_name`, [id])).rows as { subject_name: string }[];
  const subjects = subs.length ? subs.map(r => r.subject_name) : String(t.subject ?? "").split(",").map(x => x.trim()).filter(Boolean);
  const cls = (await pool.query(`SELECT class_id FROM teacher_classes WHERE teacher_id = $1`, [id])).rows as { class_id: string }[];
  const infos = await classInfos();
  const order = new Map(infos.map((c, i) => [c.id, i]));
  const classes = cls.map(r => r.class_id).sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999))
    .map(cid => infos.find(c => c.id === cid)?.name ?? cid);
  return { id: Number(t.id), name: String(t.name ?? ""), school: String(t.school ?? ""), subjects, classes, joiningDate: String(t.joining_date ?? "").split("T")[0] };
}
