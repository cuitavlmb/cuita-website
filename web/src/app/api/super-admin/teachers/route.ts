import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { schoolDate, SCHOOL } from "@/config/school.config";
import { runMigrations } from "@/lib/migrate";
import { canSeeSalary, withoutSalary } from "@/lib/salaryScope";

export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const { searchParams } = new URL(req.url);
    const school = searchParams.get("school");

    let where = "WHERE 1=1";
    const params: unknown[] = [];
    let i = 1;
    if (school) { where += ` AND t.school = $${i++}`; params.push(school); }

    const rows = await pool.query(`
      SELECT t.*,
        COALESCE(json_group_array(DISTINCT tc.class_id) FILTER (WHERE tc.class_id IS NOT NULL), '[]') AS classes,
        COALESCE(json_group_array(DISTINCT ts.subject_name) FILTER (WHERE ts.subject_name IS NOT NULL), '[]') AS subjects,
        COALESCE(json_group_array(DISTINCT json_object('classId',ct.class_id,'section',ct.section)) FILTER (WHERE ct.class_id IS NOT NULL), '[]') AS class_teacher_for,
        COALESCE((
          SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
          FROM edit_history eh WHERE eh.entity_type='teacher' AND eh.entity_id=t.id
        ), '[]') AS edit_history,
        EXISTS(SELECT 1 FROM teacher_logins tl WHERE tl.teacher_id = t.id) AS has_login
      FROM teachers t
      LEFT JOIN teacher_classes tc ON tc.teacher_id = t.id
      LEFT JOIN teacher_subjects ts ON ts.teacher_id = t.id
      LEFT JOIN class_teacher ct ON ct.teacher_id = t.id
      ${where}
      GROUP BY t.id
      ORDER BY t.school, t.name
    `, params);

    const teachers = rows.rows.map((row: any) => ({
      ...row,
      classes: row.classes ? JSON.parse(row.classes) : [],
      subjects: row.subjects ? JSON.parse(row.subjects) : [],
      class_teacher_for: row.class_teacher_for ? JSON.parse(row.class_teacher_for) : [],
      edit_history: row.edit_history ? JSON.parse(row.edit_history) : [],
    }));

    return NextResponse.json({ teachers: (await canSeeSalary(req)) ? teachers : withoutSalary(teachers) });
  } catch (e: any) {
    return NextResponse.json({ teachers: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    if (!String(b.name ?? "").trim()) return NextResponse.json({ error: "Teacher name is required." }, { status: 400 });
    for (const ct of (b.classTeacherFor || [])) {
      const taken = (await pool.query(`SELECT t.name FROM class_teacher ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.class_id=$1 AND ct.section=$2`, [ct.classId, ct.section])).rows[0] as any;
      if (taken) return NextResponse.json({ error: "That class and section already has a class teacher." }, { status: 409 });
    }
    const now = schoolDate();
    const createdBy = b.createdBy || "Super Admin";
    const subjects: string[] = Array.isArray(b.subjects) ? b.subjects.filter(Boolean) : (b.subject ? b.subject.split(",").map((s: string) => s.trim()).filter(Boolean) : []);
    const subjectDisplay = subjects.join(", ");
    const seeSalary = await canSeeSalary(req);   // before the database lock is taken (this check queries the database)
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const r = await client.query(`
        INSERT INTO teachers (teacher_id, name, subject, qualification, experience, phone, email, joining_date, salary, address, school, created_by, created_at, last_edited_by, last_edited_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        RETURNING id
      `, [`TCH-TMP-${Date.now()}`, b.name, subjectDisplay, b.qualification||"", b.experience||0, b.phone||"", b.email||"", b.joiningDate||now, seeSalary ? (b.salary||0) : 0, b.address||"", b.school||SCHOOL.shortName, createdBy, now, createdBy, now]);
      const id = r.rows[0].id;
      // Derive the canonical, incremental teacher ID from the actual row id (mirrors Student ID).
      const teacherId = `TCH-${String(id).padStart(5, "0")}`;
      await client.query(`UPDATE teachers SET teacher_id=$1 WHERE id=$2`, [teacherId, id]);
      for (const subj of subjects) {
        await client.query(`INSERT INTO teacher_subjects (teacher_id, subject_name) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, subj]);
      }
      for (const cls of (b.classes || [])) {
        await client.query(`INSERT INTO teacher_classes (teacher_id, class_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, cls]);
      }
      for (const ct of (b.classTeacherFor || [])) {
        await client.query(`INSERT INTO class_teacher (teacher_id, class_id, section) VALUES ($1,$2,$3) ON CONFLICT (teacher_id, class_id, section) DO NOTHING`, [id, ct.classId, ct.section]);
      }
      await client.query("COMMIT");
      return NextResponse.json({ id, teacherId });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}
