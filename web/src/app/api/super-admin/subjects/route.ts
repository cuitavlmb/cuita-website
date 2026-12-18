import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";

export async function GET() {
  try {
    await runMigrations();
    const rows = await pool.query(
      `SELECT class_id, subject_name, max_marks, is_grade_subject, is_default, has_oral FROM class_subjects ORDER BY class_id, id`
    );
    return NextResponse.json({ subjects: rows.rows });
  } catch (e: any) {
    return NextResponse.json({ subjects: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    const { classId, subjectName, maxMarks = 100, isGradeSubject = false, hasOral = false } = b;
    if (!classId || !subjectName) {
      return NextResponse.json({ error: "classId and subjectName required" }, { status: 400 });
    }
    await pool.query(
      `INSERT INTO class_subjects (class_id, subject_name, max_marks, is_grade_subject, has_oral)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (class_id, subject_name) DO UPDATE
         SET max_marks = EXCLUDED.max_marks, is_grade_subject = EXCLUDED.is_grade_subject, has_oral = EXCLUDED.has_oral`,
      [classId, subjectName, maxMarks, isGradeSubject, isGradeSubject ? false : hasOral]
    );
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

// Rename a subject globally (all classes) and/or change its grade type
export async function PUT(req: NextRequest) {
  try {
    await runMigrations();
    const { oldName, newName, isGradeSubject, hasOral } = await req.json();
    if (!oldName || !newName) {
      return NextResponse.json({ error: "oldName and newName required" }, { status: 400 });
    }
    // The Oral flag is per subject name, so it is set on every class's row; grade subjects never have oral
    await pool.query(
      `UPDATE class_subjects SET subject_name = $1, is_grade_subject = $2, has_oral = $3 WHERE subject_name = $4`,
      [newName, isGradeSubject ?? false, isGradeSubject ? false : (hasOral ?? false), oldName]
    );
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    const { classId, subjectName, maxMarks, isGradeSubject } = b;
    if (!classId || !subjectName) {
      return NextResponse.json({ error: "classId and subjectName required" }, { status: 400 });
    }
    const sets: string[] = [];
    const params: unknown[] = [classId, subjectName];
    if (maxMarks !== undefined) { sets.push(`max_marks = $${params.length + 1}`); params.push(maxMarks); }
    if (isGradeSubject !== undefined) { sets.push(`is_grade_subject = $${params.length + 1}`); params.push(isGradeSubject); }
    if (sets.length === 0) return NextResponse.json({ ok: true });
    await pool.query(
      `UPDATE class_subjects SET ${sets.join(", ")} WHERE class_id = $1 AND subject_name = $2`,
      params
    );
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    const { classId, subjectName } = b;
    if (!classId || !subjectName) {
      return NextResponse.json({ error: "classId and subjectName required" }, { status: 400 });
    }
    await pool.query(
      `DELETE FROM class_subjects WHERE class_id = $1 AND subject_name = $2`,
      [classId, subjectName]
    );
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
