import { isDate } from "@/lib/validate";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";

export async function GET() {
  try {
    await runMigrations();
    const rows = await pool.query(`
      SELECT et.*,
        COALESCE(json_group_array(json_object('id',ete.id,'subject',ete.subject,'date',ete.date,'startTime',ete.start_time,'endTime',ete.end_time,'oralStartTime',ete.oral_start_time,'oralEndTime',ete.oral_end_time,'maxOral',ete.max_oral,'maxWritten',ete.max_written,'maxMarks',ete.max_marks) ORDER BY ete.date, ete.start_time) FILTER (WHERE ete.id IS NOT NULL), '[]') AS entries
      FROM exam_timetables et
      LEFT JOIN exam_timetable_entries ete ON ete.exam_timetable_id = et.id
      GROUP BY et.id
      ORDER BY et.start_date DESC
    `);
    const timetables = rows.rows.map((row: any) => ({
      ...row,
      entries: row.entries ? JSON.parse(row.entries) : [],
    }));
    return NextResponse.json({ timetables });
  } catch (e: any) {
    return NextResponse.json({ timetables: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    if (!isDate(b.startDate) || !isDate(b.endDate)) return NextResponse.json({ error: "Start date and end date are required (YYYY-MM-DD)." }, { status: 400 });
    if (b.endDate < b.startDate) return NextResponse.json({ error: "The end date cannot be before the start date." }, { status: 400 });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const r = await client.query(`
        INSERT INTO exam_timetables (exam_name, exam_mode, scope, class_num, start_date, end_date, created_by, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,CURRENT_TIMESTAMP) RETURNING id
      `, [b.examName||"", b.examMode === "oral_written" ? "oral_written" : "written", b.scope||"class", b.classNum||"1", b.startDate, b.endDate, b.createdBy||"Super Admin"]);
      const id = r.rows[0].id;
      for (const entry of (b.entries || [])) {
        await client.query(`INSERT INTO exam_timetable_entries (exam_timetable_id, subject, date, start_time, end_time, oral_start_time, oral_end_time, max_oral, max_written, max_marks) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [id, entry.subject||"", entry.date, entry.startTime||"09:00", entry.endTime||"12:00", entry.oralStartTime||null, entry.oralEndTime||null,
           entry.maxOral ?? null, entry.maxWritten ?? null, entry.maxMarks ?? 100]);
      }
      await client.query("COMMIT");
      return NextResponse.json({ id });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}
