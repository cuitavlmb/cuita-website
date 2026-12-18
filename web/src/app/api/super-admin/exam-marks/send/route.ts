import { academicYearLabel } from "@/config/school.config";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";
import { getSession } from "@/lib/auth";
import { notifyStudents } from "@/lib/notify";

// "Send marks to Parent": copies the unsent marks of one class + section + exam into the parents' copy (parent_exam_marks)
// and notifies only the students whose marks were new or changed since their last send. Super admin and accountant only
// (policy.ts); marks already sent and not edited since are skipped, so sending twice notifies nobody the second time.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const sess = await getSession(req);
    if (!sess || (sess.role !== "superadmin" && sess.role !== "accountant")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const b = await req.json().catch(() => ({}));
    const classId = String(b.classId ?? ""), section = String(b.section ?? ""), examType = String(b.examType ?? "");
    const academicYear = String(b.academicYear ?? academicYearLabel());
    if (!classId || !section || !examType) return NextResponse.json({ error: "Missing required fields: classId, section, examType" }, { status: 400 });
    const sentBy = sess.name || (sess.role === "accountant" ? "Accountant" : "Super Admin");

    const sentIds: number[] = [];
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const unsent = (await client.query(
        `SELECT id, student_id, created_by, created_at FROM student_exam_marks
         WHERE class_id=$1 AND section=$2 AND exam_type=$3 AND academic_year=$4 AND unsent = 1`,
        [classId, section, examType, academicYear])).rows as any[];
      for (const m of unsent) {
        const ex = (await client.query(
          `SELECT id FROM parent_exam_marks WHERE student_id=$1 AND exam_type=$2 AND class_id=$3 AND section=$4 AND academic_year=$5`,
          [m.student_id, examType, classId, section, academicYear])).rows[0] as { id: number } | undefined;
        let pid: number;
        if (ex) {
          pid = ex.id;
          await client.query(`UPDATE parent_exam_marks SET source_id=$1, sent_at=CURRENT_TIMESTAMP WHERE id=$2`, [m.id, pid]);
          await client.query(`DELETE FROM parent_subject_marks WHERE exam_mark_id=$1`, [pid]);
        } else {
          pid = (await client.query(
            `INSERT INTO parent_exam_marks (student_id, class_id, section, exam_type, academic_year, created_by, created_at, source_id, sent_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CURRENT_TIMESTAMP) RETURNING id`,
            [m.student_id, classId, section, examType, academicYear, m.created_by, m.created_at, m.id])).rows[0].id as number;
        }
        await client.query(
          `INSERT INTO parent_subject_marks (exam_mark_id, subject, max_marks, obtained_marks, grade, max_oral, max_written, obtained_oral, obtained_written, is_absent, oral_absent, written_absent)
           SELECT $1, subject, max_marks, obtained_marks, grade, max_oral, max_written, obtained_oral, obtained_written, COALESCE(is_absent, 0), COALESCE(oral_absent, 0), COALESCE(written_absent, 0) FROM subject_marks WHERE exam_mark_id=$2`,
          [pid, m.id]);
        await client.query(`UPDATE student_exam_marks SET unsent = 0, sent_at = CURRENT_TIMESTAMP, sent_by = $1 WHERE id = $2`, [sentBy, m.id]);
        sentIds.push(Number(m.student_id));
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    // after the database lock is released (notifications use the same lock)
    await notifyStudents(sentIds.map(studentId => ({ studentId, type: "marks" as const, title: "Marks updated",
      body: `{name}'s ${examType} marks are now available.`, key: `marks-${studentId}-${examType}` })));
    return NextResponse.json({ sent: sentIds.length });
  } catch (e: unknown) {
    return dbError(e);
  }
}
