import { safeMessage, dbError } from "@/lib/dbErrors";
import { requireSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { notifyStudents } from "@/lib/notify";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    await runMigrations();
    const teacherId = String(auth.session.teacherDbId);
    const rows = await pool.query(
      `SELECT pm.*, s.name AS student_name, s.class, s.section
       FROM parent_messages pm
       JOIN students s ON s.id = pm.student_id
       JOIN class_teacher ct ON ct.class_id = s.class AND ct.section = s.section
       WHERE ct.teacher_id = $1
       ORDER BY pm.created_at DESC`,
      [teacherId]
    );
    // the students this teacher may write a remark/complaint about: their own homeroom class and section only
    const students = await pool.query(
      `SELECT s.id, s.name, s.class, s.section, s.roll_no FROM students s
       JOIN class_teacher ct ON ct.class_id = s.class AND ct.section = s.section
       WHERE ct.teacher_id = $1 AND s.is_active = 1 ORDER BY s.class, s.section, s.name`, [teacherId]);
    return NextResponse.json({ messages: rows.rows, students: students.rows });
  } catch (e: any) {
    return NextResponse.json({ messages: [], students: [], error: safeMessage(e) }, { status: 500 });
  }
}

// The class teacher writes a remark / complaint about one of their own homeroom students. It shows in that student's parents'
// Remarks & Complaints, the parents are notified, and a parent can answer once (PATCH /api/parent/messages/[id]).
export async function POST(req: NextRequest) {
  try {
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    await runMigrations();
    const b = await req.json().catch(() => ({}));
    const subject = String(b.subject ?? "").trim();
    const message = String(b.message ?? "").trim();
    if (!b.studentId || !subject || !message) return NextResponse.json({ error: "Missing required fields: studentId, subject, message" }, { status: 400 });
    if (subject.length > 200 || message.length > 5000) return NextResponse.json({ error: "Subject or message is too long" }, { status: 400 });
    const own = await pool.query(
      `SELECT s.id FROM students s JOIN class_teacher ct ON ct.class_id = s.class AND ct.section = s.section
       WHERE s.id = $1 AND ct.teacher_id = $2`, [b.studentId, auth.session.teacherDbId]);
    if (own.rows.length === 0) return NextResponse.json({ error: "Not your student" }, { status: 403 });
    const teacherName = auth.session.name;
    const r = await pool.query(
      `INSERT INTO parent_messages (student_id, parent_phone, subject, message, status, sender, teacher_name)
       VALUES ($1,'',$2,$3,'pending','teacher',$4) RETURNING id`,
      [b.studentId, subject, message, teacherName]);
    const id = r.rows[0].id as number;
    await notifyStudents([{ studentId: Number(b.studentId), type: "remark", title: "Message from class teacher",
      body: `${teacherName} added a remark about {name}: "${subject.slice(0, 60)}".`, key: `remark-${id}` }]);
    return NextResponse.json({ id });
  } catch (e: any) {
    return dbError(e);
  }
}
