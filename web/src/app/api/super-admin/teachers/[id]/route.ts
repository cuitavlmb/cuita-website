import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { schoolDate, SCHOOL } from "@/config/school.config";
import { runMigrations } from "@/lib/migrate";
import { canSeeSalary } from "@/lib/salaryScope";
import { getSession } from "@/lib/auth";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await runMigrations();
    const b = await req.json();
    if ((await getSession(req))?.role === "accountant") {
      // an accountant edits basic details only (never salary, subjects, classes, joining date)
      const when = schoolDate();
      const by = (await getSession(req))!.name;
      await pool.query(`UPDATE teachers SET name=$1, qualification=$2, experience=$3, phone=$4, email=$5, address=$6, last_edited_by=$7, last_edited_at=$8 WHERE id=$9`, [b.name, b.qualification || "", b.experience || 0, b.phone || "", b.email || "", b.address || "", by, when, id]);
      if (b.changes) await pool.query(`INSERT INTO edit_history (entity_type, entity_id, timestamp, edited_by, changes) VALUES ('teacher',$1,CURRENT_TIMESTAMP,$2,$3)`, [id, by, b.changes]);
      return NextResponse.json({ ok: true });
    }
    const now = schoolDate();
    const editedBy = b.editedBy || "Super Admin";
    const subjects: string[] = Array.isArray(b.subjects) ? b.subjects.filter(Boolean) : (b.subject ? b.subject.split(",").map((s: string) => s.trim()).filter(Boolean) : []);
    const subjectDisplay = subjects.join(", ");
    const seeSalary = await canSeeSalary(req);   // read the login BEFORE taking the database lock (the check itself queries the database)
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`
        UPDATE teachers SET name=$1, subject=$2, qualification=$3, experience=$4, phone=$5, email=$6,
          joining_date=$7, salary=COALESCE($8, salary), address=$9, school=$10, last_edited_by=$11, last_edited_at=$12
        WHERE id=$13
      `, [b.name, subjectDisplay, b.qualification||"", b.experience||0, b.phone||"", b.email||"", b.joiningDate, seeSalary ? (b.salary||0) : null, b.address||"", b.school||SCHOOL.shortName, editedBy, now, id]);
      await client.query(`DELETE FROM teacher_subjects WHERE teacher_id=$1`, [id]);
      for (const subj of subjects) {
        await client.query(`INSERT INTO teacher_subjects (teacher_id, subject_name) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, subj]);
      }
      await client.query(`DELETE FROM teacher_classes WHERE teacher_id=$1`, [id]);
      for (const cls of (b.classes || [])) {
        await client.query(`INSERT INTO teacher_classes (teacher_id, class_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, cls]);
      }
      await client.query(`DELETE FROM class_teacher WHERE teacher_id=$1`, [id]);
      for (const ct of (b.classTeacherFor || [])) {
        await client.query(`INSERT INTO class_teacher (teacher_id, class_id, section) VALUES ($1,$2,$3) ON CONFLICT (teacher_id, class_id, section) DO NOTHING`, [id, ct.classId, ct.section]);
      }
      if (b.changes) {
        await client.query(`INSERT INTO edit_history (entity_type, entity_id, timestamp, edited_by, changes) VALUES ('teacher',$1,CURRENT_TIMESTAMP,$2,$3)`, [id, editedBy, b.changes]);
      }
      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await pool.query(`DELETE FROM teachers WHERE id=$1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
