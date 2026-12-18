import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireChild } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";

// Exam marks + attendance for one child. Marks come from the SENT copy (parent_exam_marks): they reach
// parents only after "Send marks to Parent".
export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const id = auth.value.child.id;

    const marks = await pool.query(`
      SELECT sem.id, sem.exam_type, sem.academic_year,
        COALESCE(
          json_group_array(
            json_object('subject', sm.subject, 'maxMarks', sm.max_marks, 'obtainedMarks', sm.obtained_marks,
                        'grade', sm.grade, 'isGradeSubject', (sm.grade IS NOT NULL),
                        'maxOral', sm.max_oral, 'maxWritten', sm.max_written, 'obtainedOral', sm.obtained_oral, 'obtainedWritten', sm.obtained_written,
                        'absent', (COALESCE(sm.is_absent, 0) = 1))
            ORDER BY sm.subject
          ) FILTER (WHERE sm.id IS NOT NULL),
          '[]'
        ) AS subject_marks
      FROM parent_exam_marks sem
      LEFT JOIN parent_subject_marks sm ON sm.exam_mark_id = sem.id
      WHERE sem.student_id = $1
      GROUP BY sem.id
      ORDER BY sem.created_at DESC
    `, [id]);

    const exams = (marks.rows as any[]).map((r) => ({
      id: Number(r.id),
      examType: r.exam_type ?? "",
      academicYear: r.academic_year ?? "",
      subjects: (r.subject_marks ? JSON.parse(r.subject_marks) : []).map((s: any) => ({
        subject: s.subject ?? "",
        maxMarks: Number(s.maxMarks) || 0,
        obtainedMarks: Number(s.obtainedMarks) || 0,
        grade: s.grade ?? null,
        isGradeSubject: !!s.isGradeSubject,
        maxOral: s.maxOral ?? null,
        maxWritten: s.maxWritten ?? null,
        obtainedOral: s.obtainedOral ?? null,
        obtainedWritten: s.obtainedWritten ?? null,
        absent: s.absent === true || s.absent === 1,     // "Ab": absent, counted as 0
      })),
    }));

    const att = await pool.query(`
      SELECT ar.date, ae.status
      FROM attendance_records ar
      JOIN attendance_entries ae ON ae.attendance_record_id = ar.id AND ae.student_id = $1
      ORDER BY ar.date DESC
    `, [id]);
    const records = (att.rows as any[]).map((r) => ({ date: String(r.date).split("T")[0], status: r.status }));
    const present = records.filter((r) => r.status === "Present").length;
    const absent = records.filter((r) => r.status === "Absent").length;

    return NextResponse.json({
      exams,
      attendance: {
        present,
        absent,
        percentage: present + absent > 0 ? Number(((present / (present + absent)) * 100).toFixed(1)) : 0,
        recent: records.slice(0, 10),
      },
    });
  } catch (e: any) {
    return serverError(e);
  }
}
