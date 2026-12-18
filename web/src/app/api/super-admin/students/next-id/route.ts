import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { dbError } from "@/lib/dbErrors";
import { RULES } from "@/config/school.config";

export const dynamic = "force-dynamic";

// The id the next new student will get (STU-00042): the Add Student form shows it, like the website does. A tiny answer, so the
// phone does not download every student just to count them.
export async function GET() {
  try {
    const r = await pool.query(`SELECT COALESCE(MAX(id), 0) + 1 AS next FROM students`);
    const n = Number((r.rows[0] as { next?: number })?.next ?? 1);
    return NextResponse.json({ next: n, studentId: `${RULES.idPrefix.student}${String(n).padStart(5, "0")}` });
  } catch (e: unknown) {
    return dbError(e);
  }
}
