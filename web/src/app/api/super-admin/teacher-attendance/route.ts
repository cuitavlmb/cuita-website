import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { notifyAttendanceMarked } from "@/lib/staffNotify";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { isDate } from "@/lib/validate";
import { schoolDate } from "@/lib/salary";
import { STAFF_ATT_STATUSES } from "@/lib/staffAttendance";

const STATUSES: readonly string[] = STAFF_ATT_STATUSES;
const today = () => schoolDate();   // the school's (India) day, the server clock is UTC

// Teacher attendance (super admin and accountant; the access rule is in src/lib/policy.ts).
//   GET ?date=YYYY-MM-DD            -> every teacher with that day's saved status (or null)
//   GET ?teacherId=&from=&to=       -> the saved days of one teacher (from / to optional)
//   GET                             -> every saved day of every teacher (for the View Records summary)
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const q = new URL(req.url).searchParams;
    const date = q.get("date");
    if (date) {
      if (!isDate(date)) return NextResponse.json({ error: "Date must be YYYY-MM-DD." }, { status: 400 });
      const rows = await pool.query(`
        SELECT t.id AS teacher_id, t.id AS person_id, t.name, t.teacher_id AS code, t.subject, ta.status, ta.marked_by, ta.updated_at
        FROM teachers t LEFT JOIN teacher_attendance ta ON ta.teacher_id = t.id AND ta.date = $1
        ORDER BY t.name`, [date]);
      return NextResponse.json({ date, teachers: rows.rows });
    }
    const params: unknown[] = [];
    let where = "WHERE 1=1";
    const teacherId = q.get("teacherId");
    if (teacherId) { params.push(teacherId); where += ` AND ta.teacher_id = $${params.length}`; }
    const from = q.get("from"), to = q.get("to");
    if (from) { params.push(from); where += ` AND ta.date >= $${params.length}`; }
    if (to) { params.push(to); where += ` AND ta.date <= $${params.length}`; }
    const rows = await pool.query(`
      SELECT ta.teacher_id, ta.teacher_id AS person_id, ta.date, ta.status, ta.marked_by, ta.updated_at
      FROM teacher_attendance ta ${where} ORDER BY ta.date DESC`, params);
    return NextResponse.json({ records: rows.rows });
  } catch (e: unknown) {
    return NextResponse.json({ teachers: [], records: [], error: safeMessage(e) }, { status: 500 });
  }
}

// POST { date, markedBy, entries: [{ teacherId, status }] } saves the day; saving again updates it.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    if (!isDate(b.date)) return NextResponse.json({ error: "Date is required (YYYY-MM-DD)." }, { status: 400 });
    if (b.date > today()) return NextResponse.json({ error: "Attendance cannot be marked for a future date." }, { status: 400 });
    const entries: { teacherId: number; status: string }[] = Array.isArray(b.entries) ? b.entries : [];
    if (entries.length === 0) return NextResponse.json({ error: "No teachers to save." }, { status: 400 });
    for (const e of entries) {
      if (!e || !Number.isInteger(Number(e.teacherId))) return NextResponse.json({ error: "Each entry needs a teacherId." }, { status: 400 });
      if (!STATUSES.includes(e.status)) return NextResponse.json({ error: "Status must be Present, Absent (full day) or Half Day Absent." }, { status: 400 });
    }
    const markedBy = String(b.markedBy || "Admin").slice(0, 100);
    const now = new Date().toISOString();
    let after: (() => Promise<void>) | null = null;   // told after the connection is given back (never while it is held)
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const known = new Set(((await client.query(`SELECT id FROM teachers`)).rows as { id: number }[]).map(r => Number(r.id)));
      for (const e of entries) {
        if (!known.has(Number(e.teacherId))) { await client.query("ROLLBACK"); return NextResponse.json({ error: `Teacher ${e.teacherId} does not exist.` }, { status: 400 }); }
        await client.query(`
          INSERT INTO teacher_attendance (teacher_id, date, status, marked_by, updated_at) VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (teacher_id, date) DO UPDATE SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by, updated_at = EXCLUDED.updated_at`,
          [Number(e.teacherId), b.date, e.status, markedBy, now]);
      }
      await client.query("COMMIT");
      after = async () => { for (const e of entries) await notifyAttendanceMarked({ kind: "teacher", id: Number(e.teacherId) }, b.date, e.status, await getSession(req)); };
      return NextResponse.json({ ok: true, saved: entries.length });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); await after?.(); }
  } catch (e: unknown) {
    return dbError(e);
  }
}
