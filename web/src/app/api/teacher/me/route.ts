import { dbError } from "@/lib/dbErrors";
import { requireSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const teacherId = String(auth.session.teacherDbId);
    
    const rows = await pool.query(`
      SELECT t.*,
        COALESCE(json_group_array(DISTINCT tc.class_id) FILTER (WHERE tc.class_id IS NOT NULL), '[]') AS classes,
        COALESCE(json_group_array(DISTINCT json_object('classId',ct.class_id,'section',ct.section)) FILTER (WHERE ct.class_id IS NOT NULL), '[]') AS class_teacher_for
      FROM teachers t
      LEFT JOIN teacher_classes tc ON tc.teacher_id = t.id
      LEFT JOIN class_teacher ct ON ct.teacher_id = t.id
      WHERE t.id = $1
      GROUP BY t.id
    `, [teacherId]);

    const row = rows.rows[0] as any;
    if (!row) return NextResponse.json({ error: "Teacher not found" }, { status: 404 });
    const teacher = {
      ...row,
      classes: row.classes ? JSON.parse(row.classes) : [],
      class_teacher_for: row.class_teacher_for ? JSON.parse(row.class_teacher_for) : [],
    };
    return NextResponse.json({ teacher });
  } catch (e: any) {
    return dbError(e);
  }
}
