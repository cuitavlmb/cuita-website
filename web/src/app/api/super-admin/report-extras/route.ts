import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { getTeacherAssignedClasses, getTeacherName } from "@/lib/teacherScope";

const GRADES = ["A+", "A", "B+", "B", "C+", "C"];
// pe / cursive: chosen here only when Marks Entry has no PE / Cursive for the card's exams (the card prefers Marks Entry)
const FIELDS = ["coCurricular", "cultural", "valuesMorals", "communication", "discipline", "pe", "cursive"] as const;
const COLUMNS = ["co_curricular", "cultural", "values_morals", "communication", "discipline", "pe", "cursive"];
const KEEP_IF_MISSING = new Set(["pe", "cursive"]);   // an older app that does not send them keeps what was saved

// GET ?year=2025-26[&student_id=12][&class=1&teacherId=3] — class is only used for the teacher check → { extras: [{ studentId, coCurricular, ... }] }
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const { searchParams } = new URL(req.url);
    const year      = searchParams.get("year");
    const studentId = searchParams.get("student_id");
    const classId   = searchParams.get("class");
    const teacherId = searchParams.get("teacherId");

    if (teacherId && classId) {
      const assigned = await getTeacherAssignedClasses(teacherId);
      if (!assigned.includes(classId)) {
        return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
      }
    }

    let where = "WHERE 1=1";
    const params: unknown[] = [];
    let i = 1;
    if (year)      { where += ` AND e.academic_year = $${i++}`; params.push(year); }
    if (studentId) { where += ` AND e.student_id = $${i++}`; params.push(studentId); }

    const rows = await pool.query(
      `SELECT e.* FROM student_report_extras e
       JOIN students s ON s.id = e.student_id ${where}`,
      params
    );
    const extras = (rows.rows as any[]).map(r => ({
      studentId: r.student_id,
      academicYear: r.academic_year,
      coCurricular: r.co_curricular ?? "",
      cultural: r.cultural ?? "",
      valuesMorals: r.values_morals ?? "",
      communication: r.communication ?? "",
      discipline: r.discipline ?? "",
      pe: r.pe ?? "",
      cursive: r.cursive ?? "",
    }));
    return NextResponse.json({ extras });
  } catch (e: any) {
    return NextResponse.json({ extras: [], error: safeMessage(e) });
  }
}

// POST { academicYear, classId, teacherId?, updatedBy?, rows: [{ studentId, coCurricular, ... }] } — saves the whole sheet
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    const year = b.academicYear;
    const rows: any[] = Array.isArray(b.rows) ? b.rows : [];
    if (!year || !b.classId) {
      return NextResponse.json({ error: "Missing required fields: academicYear, classId" }, { status: 400 });
    }

    let updatedBy = b.updatedBy ?? "Super Admin";
    if (b.teacherId) {
      const assigned = await getTeacherAssignedClasses(b.teacherId);
      if (!assigned.includes(b.classId)) {
        return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
      }
      updatedBy = await getTeacherName(b.teacherId);
    }

    for (const r of rows) {
      for (const f of FIELDS) {
        const v = (r[f] ?? "") as string;
        if (v !== "" && !GRADES.includes(v)) {
          return NextResponse.json({ error: `Invalid grade "${v}"` }, { status: 400 });
        }
      }
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (const r of rows) {
        // Skip unknown students
        const st = await client.query(`SELECT id FROM students WHERE id=$1`, [r.studentId]);
        if (st.rows.length === 0) continue;
        const vals = FIELDS.map(f => (r[f] ? String(r[f]) : null));
        const ph = COLUMNS.map((_, k) => "$" + (k + 3)).join(",");
        const byPos = "$" + (COLUMNS.length + 3);
        await client.query(
          `INSERT INTO student_report_extras
             (student_id, academic_year, ${COLUMNS.join(", ")}, updated_by, updated_at)
           VALUES ($1,$2,${ph},${byPos},CURRENT_TIMESTAMP)
           ON CONFLICT (student_id, academic_year) DO UPDATE SET
             ${COLUMNS.map((c, k) => (KEEP_IF_MISSING.has(c) && !(FIELDS[k] in r) ? `${c}=student_report_extras.${c}` : `${c}=excluded.${c}`)).join(", ")},
             updated_by=excluded.updated_by, updated_at=CURRENT_TIMESTAMP`,
          [r.studentId, year, ...vals, updatedBy]
        );
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
