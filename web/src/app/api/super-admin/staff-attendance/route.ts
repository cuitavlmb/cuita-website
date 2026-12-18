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

// Staff attendance (drivers, helpers, accountants ... everyone in the Staffs list). Super admin and accountant
// (the access rule is in src/lib/policy.ts). Same shape as teacher-attendance.
//   GET ?date=YYYY-MM-DD            -> every staff member with that day's saved status (or null)
//   GET ?staffId=&from=&to=         -> the saved days of one staff member (from / to optional)
//   GET                             -> every saved day of every staff member (for the View Records summary)
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const q = new URL(req.url).searchParams;
    const date = q.get("date");
    if (date) {
      if (!isDate(date)) return NextResponse.json({ error: "Date must be YYYY-MM-DD." }, { status: 400 });
      const rows = await pool.query(`
        SELECT s.id AS staff_id, s.id AS person_id, s.name, s.staff_id AS code, s.role, sa.status, sa.marked_by, sa.updated_at
        FROM staff s LEFT JOIN staff_attendance sa ON sa.staff_id = s.id AND sa.date = $1
        ORDER BY s.name`, [date]);
      return NextResponse.json({ date, staff: rows.rows });
    }
    const params: unknown[] = [];
    let where = "WHERE 1=1";
    const staffId = q.get("staffId");
    if (staffId) { params.push(staffId); where += ` AND sa.staff_id = $${params.length}`; }
    const from = q.get("from"), to = q.get("to");
    if (from) { params.push(from); where += ` AND sa.date >= $${params.length}`; }
    if (to) { params.push(to); where += ` AND sa.date <= $${params.length}`; }
    const rows = await pool.query(`
      SELECT sa.staff_id, sa.staff_id AS person_id, sa.date, sa.status, sa.marked_by, sa.updated_at
      FROM staff_attendance sa ${where} ORDER BY sa.date DESC`, params);
    return NextResponse.json({ records: rows.rows });
  } catch (e: unknown) {
    return NextResponse.json({ staff: [], records: [], error: safeMessage(e) }, { status: 500 });
  }
}

// POST { date, markedBy, entries: [{ staffId, status }] } saves the day; saving again updates it.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    if (!isDate(b.date)) return NextResponse.json({ error: "Date is required (YYYY-MM-DD)." }, { status: 400 });
    if (b.date > schoolDate()) return NextResponse.json({ error: "Attendance cannot be marked for a future date." }, { status: 400 });
    const entries: { staffId: number; status: string }[] = Array.isArray(b.entries) ? b.entries : [];
    if (entries.length === 0) return NextResponse.json({ error: "No staff to save." }, { status: 400 });
    for (const e of entries) {
      if (!e || !Number.isInteger(Number(e.staffId))) return NextResponse.json({ error: "Each entry needs a staffId." }, { status: 400 });
      if (!STATUSES.includes(e.status)) return NextResponse.json({ error: "Status must be Present, Absent (full day) or Half Day Absent." }, { status: 400 });
    }
    const markedBy = String(b.markedBy || "Admin").slice(0, 100);
    const now = new Date().toISOString();
    let after: (() => Promise<void>) | null = null;   // told after the connection is given back (never while it is held)
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const known = new Set(((await client.query(`SELECT id FROM staff`)).rows as { id: number }[]).map(r => Number(r.id)));
      for (const e of entries) {
        if (!known.has(Number(e.staffId))) { await client.query("ROLLBACK"); return NextResponse.json({ error: `Staff member ${e.staffId} does not exist.` }, { status: 400 }); }
        await client.query(`
          INSERT INTO staff_attendance (staff_id, date, status, marked_by, updated_at) VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (staff_id, date) DO UPDATE SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by, updated_at = EXCLUDED.updated_at`,
          [Number(e.staffId), b.date, e.status, markedBy, now]);
      }
      await client.query("COMMIT");
      after = async () => {
        const acc = new Set(((await pool.query(`SELECT id FROM staff WHERE role='Accountant'`)).rows as { id: number }[]).map(r => Number(r.id)));
        for (const e of entries) if (acc.has(Number(e.staffId))) await notifyAttendanceMarked({ kind: "accountant", id: Number(e.staffId) }, b.date, e.status, await getSession(req));
      };
      return NextResponse.json({ ok: true, saved: entries.length });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); await after?.(); }
  } catch (e: unknown) {
    return dbError(e);
  }
}
