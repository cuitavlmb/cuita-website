import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await runMigrations();
    const b = await req.json();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`UPDATE exam_timetables SET exam_name=$1, scope=$2, class_num=$3, start_date=$4, end_date=$5, exam_mode=$6 WHERE id=$7`,
        [b.examName||"", b.scope||"class", b.classNum||"1", b.startDate, b.endDate, b.examMode === "oral_written" ? "oral_written" : "written", id]);
      if (b.entries) {
        await client.query(`DELETE FROM exam_timetable_entries WHERE exam_timetable_id=$1`, [id]);
        for (const entry of b.entries) {
          await client.query(`INSERT INTO exam_timetable_entries (exam_timetable_id, subject, date, start_time, end_time, oral_start_time, oral_end_time, max_oral, max_written, max_marks) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [id, entry.subject||"", entry.date, entry.startTime||"09:00", entry.endTime||"12:00", entry.oralStartTime||null, entry.oralEndTime||null,
             entry.maxOral ?? null, entry.maxWritten ?? null, entry.maxMarks ?? 100]);
        }
      }
      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    await pool.query(`UPDATE exam_timetables SET is_completed=$1 WHERE id=$2`, [b.isCompleted === true, id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await pool.query(`DELETE FROM exam_timetables WHERE id=$1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
