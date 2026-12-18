import { safeMessage } from "@/lib/dbErrors";
import { requireSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { getTeacherAssignedClasses } from "@/lib/teacherScope";
import { withoutStudentIds } from "@/lib/salaryScope";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const teacherId = String(auth.session.teacherDbId);
    const cls = searchParams.get("class");
    const section = searchParams.get("section");
    
    const assignedClasses = await getTeacherAssignedClasses(teacherId);
    if (assignedClasses.length === 0) return NextResponse.json({ students: [], assignedClasses: [] });

    if (cls && !assignedClasses.includes(cls)) {
      return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
    }

    const classList = cls ? [cls] : assignedClasses;
    let i = 1;
    const classPlaceholders = classList.map(() => `$${i++}`).join(",");
    // Navodaya-flagged 4th/5th students follow the Navodaya class academically while
    // keeping class 4/5. A teacher assigned to Navodaya must also see them.
    const includeNavodaya = classList.includes("navodaya");
    let where = `WHERE s.is_active = true AND (s.class IN (${classPlaceholders})${includeNavodaya ? " OR s.has_navodaya = 1" : ""})`;
    const params: unknown[] = [...classList];
    if (section) { where += ` AND s.section = $${i++}`; params.push(section); }

    const rows = await pool.query(`
      SELECT s.*,
        COALESCE(json_group_array(json_object('id',scf.id,'student_id',scf.student_id,'name',scf.name,'amount',scf.amount,'discount',scf.discount) ORDER BY scf.id) FILTER (WHERE scf.id IS NOT NULL), '[]') AS custom_fees,
        COALESCE(fc_sum.fees_paid, 0) AS fees_paid
      FROM students s
      LEFT JOIN student_custom_fees scf ON scf.student_id = s.id
      LEFT JOIN (SELECT student_id, SUM(amount) AS fees_paid FROM fee_collections GROUP BY student_id) fc_sum ON fc_sum.student_id = s.id
      ${where}
      GROUP BY s.id, fc_sum.fees_paid
      ORDER BY s.class, s.section, s.roll_no
    `, params);

    // Aadhaar, father's Aadhaar, SATS, PEN and caste are office-only: never sent to a teacher
    const students = withoutStudentIds(rows.rows as any[]).map((row: any) => ({
      ...row,
      custom_fees: row.custom_fees ? JSON.parse(row.custom_fees) : [],
      fee_edits: row.fee_edits ? JSON.parse(row.fee_edits) : [],
    }));

    return NextResponse.json({ students, assignedClasses });
  } catch (e: any) {
    return NextResponse.json({ students: [], error: safeMessage(e) }, { status: 500 });
  }
}
