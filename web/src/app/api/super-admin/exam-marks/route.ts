import { academicYearLabel } from "@/config/school.config";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { getSession } from "@/lib/auth";
import { getParentChildren } from "@/lib/parentScope";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { getTeacherAssignedClasses, getTeacherName } from "@/lib/teacherScope";
import { runMigrations } from "@/lib/migrate";

export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const { searchParams } = new URL(req.url);
    let studentId = searchParams.get("student_id");
    const classId   = searchParams.get("class");
    const section   = searchParams.get("section");
    let teacherId = searchParams.get("teacherId");

    const sess = await getSession(req);
    // Staff read the working copy; a parent only ever reads what was sent with "Send marks to Parent".
    const forParent = sess?.role === "parent";
    const HEAD = forParent ? "parent_exam_marks" : "student_exam_marks";
    const SUBJ = forParent ? "parent_subject_marks" : "subject_marks";
    if (sess?.role === "teacher") teacherId = String(sess.teacherDbId);
    else if (sess?.role === "parent") {
      const kids = await getParentChildren(sess.phone as string);
      if (!studentId || !kids.some((c: any) => String(c.id) === String(studentId))) return NextResponse.json({ error: "Not your child" }, { status: 403 });
      teacherId = null;
    }

    let assignedClasses: string[] | null = null;
    if (teacherId) {
      assignedClasses = await getTeacherAssignedClasses(teacherId);
      if (classId && !assignedClasses.includes(classId)) {
        return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
      }
    }

    let where = "WHERE 1=1";
    const params: unknown[] = [];
    let i = 1;
    if (studentId) { where += ` AND sem.student_id = $${i++}`; params.push(studentId); }
    if (classId)   { where += ` AND sem.class_id = $${i++}`; params.push(classId); }
    if (section)   { where += ` AND sem.section = $${i++}`; params.push(section); }
    if (!classId && assignedClasses) {
      if (assignedClasses.length === 0) {
        where += ` AND 1=0`;
      } else {
        const placeholders = assignedClasses.map(() => `$${i++}`).join(",");
        where += ` AND sem.class_id IN (${placeholders})`;
        params.push(...assignedClasses);
      }
    }
    const rows = await pool.query(`
      SELECT sem.*,
        COALESCE(
          json_group_array(
            json_object(
              'subject',      sm.subject,
              'maxMarks',     sm.max_marks,
              'obtainedMarks',sm.obtained_marks,
              'maxOral',      sm.max_oral,
              'maxWritten',   sm.max_written,
              'obtainedOral', sm.obtained_oral,
              'obtainedWritten', sm.obtained_written,
              'grade',        sm.grade,
              'isGradeSubject', (sm.grade IS NOT NULL),
              'absent',       (COALESCE(sm.is_absent, 0) = 1),
              'absentOral',   (COALESCE(sm.oral_absent, 0) = 1),
              'absentWritten',(COALESCE(sm.written_absent, 0) = 1)
            ) ORDER BY sm.subject
          ) FILTER (WHERE sm.id IS NOT NULL),
          '[]'
        ) AS subject_marks
      FROM ${HEAD} sem
      LEFT JOIN ${SUBJ} sm ON sm.exam_mark_id = sem.id
      ${where}
      GROUP BY sem.id
      ORDER BY sem.created_at DESC
    `, params);
    const examMarks = (rows.rows as any[]).map((r) => ({
      ...r,
      subject_marks: r.subject_marks ? JSON.parse(r.subject_marks) : [],
    }));
    return NextResponse.json({ examMarks });
  } catch (e: any) {
    return NextResponse.json({ examMarks: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    const sess = await getSession(req);
    if (sess?.role === "teacher") b.teacherId = sess.teacherDbId;

    // Required fields guard
    if (!b.studentId || !b.examType || !b.classId || !b.section) {
      return NextResponse.json({ error: "Missing required fields: studentId, examType, classId, section" }, { status: 400 });
    }

    const subjectMarks: any[] = b.subjectMarks ?? b.subjects ?? [];
    const academicYear = b.academicYear ?? academicYearLabel();
    let createdBy = b.createdBy ?? "Super Admin";

    if (b.teacherId) {
      const assigned = await getTeacherAssignedClasses(b.teacherId);
      if (!assigned.includes(b.classId)) {
        return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
      }
      createdBy = await getTeacherName(b.teacherId);
    }

    const stu = (await pool.query(`SELECT class, has_navodaya FROM students WHERE id=$1`, [b.studentId])).rows[0] as { class: string; has_navodaya: number } | undefined;
    if (!stu) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    // a Navodaya-flagged 4th/5th student follows the Navodaya class academically
    if (String(stu.class) !== String(b.classId) && !(String(b.classId) === "navodaya" && stu.has_navodaya)) return NextResponse.json({ error: "This student is not in that class." }, { status: 400 });


    // Marks are NOT sent to parents here: "Send marks to Parent" (exam-marks/send) copies them over and notifies.
    const rows: (string | number | null)[][] = [];
    for (const sm of subjectMarks) {
      if (!sm.subject) continue;
      // "Ab": absent. Kept with 0 marks (so totals count it as 0) and a flag (shown as Ab).
      // An oral + written subject has a flag per part (absent for the oral only, the written only, or both);
      // is_absent means the whole subject: both parts, or the single box of any other subject.
      const isAbText    = (v: unknown) => String(v ?? "").trim().toLowerCase() === "ab";
      const gradeSubj   = sm.isGradeSubject === true || (sm.grade != null && !isAbText(sm.grade));
      // Oral + written subject: each part is clamped to its own maximum and the totals are always their sum
      const split = !gradeSubj && sm.maxOral != null && sm.maxWritten != null;
      const wholeOld    = sm.absent === true && sm.absentOral === undefined && sm.absentWritten === undefined;   // an older app: whole subject
      const absOral     = split && (sm.absentOral === true || wholeOld);
      const absWritten  = split && (sm.absentWritten === true || wholeOld);
      const absent      = split ? absOral && absWritten : (sm.absent === true || isAbText(sm.grade));
      const isGrade     = !absent && gradeSubj;
      const maxOral    = split ? Math.max(0, Number(sm.maxOral))    : null;
      const maxWritten = split ? Math.max(0, Number(sm.maxWritten)) : null;
      const obtOral    = split ? (absOral ? 0 : Math.min(Math.max(0, Number(sm.obtainedOral    ?? 0)), maxOral as number))    : null;
      const obtWritten = split ? (absWritten ? 0 : Math.min(Math.max(0, Number(sm.obtainedWritten ?? 0)), maxWritten as number)) : null;
      const gradeOnly   = absent && (sm.isGradeSubject === true) ;
      const maxMarks    = isGrade || gradeOnly ? 0 : split ? (maxOral as number) + (maxWritten as number) : (sm.maxMarks  != null ? Number(sm.maxMarks)  : 100);
      const obtained    = isGrade || absent ? 0 : split ? (obtOral as number) + (obtWritten as number) : (sm.obtainedMarks != null ? Math.max(0, Math.min(Number(sm.obtainedMarks), maxMarks)) : 0);
      const grade       = isGrade ? (sm.grade ?? null) : gradeOnly ? "Ab" : null;
      rows.push([sm.subject, maxMarks, obtained, grade, maxOral, maxWritten, obtOral, obtWritten, absent ? 1 : 0, absOral ? 1 : 0, absWritten ? 1 : 0]);
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Upsert the exam mark header (per student)
      const existing = await client.query(
        `SELECT id FROM student_exam_marks
         WHERE student_id=$1 AND exam_type=$2 AND class_id=$3 AND section=$4 AND academic_year=$5`,
        [b.studentId, b.examType, b.classId, b.section, academicYear]
      );

      let markId: number;
      if (existing.rows.length > 0) {
        markId = existing.rows[0].id as number;
        // Saving the very same marks again must not make "Send marks to Parent" available again
        const old = (await client.query(
          `SELECT subject, max_marks, obtained_marks, grade, max_oral, max_written, obtained_oral, obtained_written, is_absent, oral_absent, written_absent FROM subject_marks WHERE exam_mark_id = $1`, [markId])).rows as any[];
        const norm = (r: unknown[]) => JSON.stringify(r.map(v => v ?? null));
        const before = old.map(o => norm([o.subject, o.max_marks, o.obtained_marks, o.grade, o.max_oral, o.max_written, o.obtained_oral, o.obtained_written, Number(o.is_absent) || 0, Number(o.oral_absent) || 0, Number(o.written_absent) || 0])).sort();
        const after2 = rows.map(norm).sort();
        if (JSON.stringify(before) !== JSON.stringify(after2)) await client.query(`UPDATE student_exam_marks SET unsent = 1 WHERE id = $1`, [markId]);
        // Wipe old subject rows before reinserting
        await client.query(`DELETE FROM subject_marks WHERE exam_mark_id = $1`, [markId]);
      } else {
        const r = await client.query(
          `INSERT INTO student_exam_marks
             (student_id, class_id, section, exam_type, academic_year, created_by, created_at, unsent)
           VALUES ($1,$2,$3,$4,$5,$6,CURRENT_TIMESTAMP,1)
           RETURNING id`,
          [b.studentId, b.classId, b.section, b.examType, academicYear, createdBy]
        );
        markId = r.rows[0].id as number;
      }

      // One row per subject: grade subjects use the grade column, marks subjects use obtained_marks
      for (const r of rows) {
        await client.query(
          `INSERT INTO subject_marks (exam_mark_id, subject, max_marks, obtained_marks, grade, max_oral, max_written, obtained_oral, obtained_written, is_absent, oral_absent, written_absent)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [markId, ...r]
        );
      }

      await client.query("COMMIT");
      return NextResponse.json({ id: markId });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (e: any) {
    return dbError(e);
  }
}
