import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

// Deletes ALL of a student's academic records (marks + attendance entries).
// Used when a 4th/5th student switches academic stream to/from Navodaya — their
// prior-stream marks and attendance are invalidated and must be cleared.
//   - student_exam_marks: deleting the header rows cascades to subject_marks (FK ON DELETE CASCADE).
//   - attendance_entries: delete only this student's entries; the parent
//     attendance_records row is class-shared and must stay for other students.
export async function POST(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM student_exam_marks WHERE student_id=$1`, [id]);
    await client.query(`DELETE FROM attendance_entries WHERE student_id=$1`, [id]);
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    await client.query("ROLLBACK");
    return dbError(e);
  } finally {
    client.release();
  }
}
