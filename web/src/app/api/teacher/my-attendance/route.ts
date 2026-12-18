import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { safeMessage } from "@/lib/dbErrors";
import { requireSession } from "@/lib/auth";
import { monthRef, schoolDate } from "@/lib/salary";
import { HALF_DAY_ABSENT } from "@/lib/staffAttendance";

export const dynamic = "force-dynamic";

// A teacher's own attendance, marked by the office: today's status, this month, overall, and the day list.
// Always the logged-in teacher (taken from the login, never from the request).
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const id = Number(auth.session.teacherDbId);
    const today = schoolDate();
    const [y, mo] = today.split("-").map(Number);
    const m = monthRef(y, mo);
    const days = (await pool.query(`SELECT date, status FROM teacher_attendance WHERE teacher_id = $1 ORDER BY date DESC`, [id])).rows as { date: string; status: string }[];
    const thisMonth = days.filter(d => d.date >= m.first && d.date <= m.last);
    // FA = full day absent ("Absent"), HA = half day absent; absent = FA + HA / 2 days, a half day counts half present
    const summary = (rows: typeof days) => {
      const n = (s: string) => rows.filter(r => r.status === s).length;
      const present = n("Present"), fullAbsent = n("Absent"), halfAbsent = n(HALF_DAY_ABSENT);
      return { present, fullAbsent, halfAbsent, absent: fullAbsent + halfAbsent / 2, marked: rows.length,
        percent: rows.length ? Math.round(100 * (present + halfAbsent / 2) / rows.length) : null };
    };
    return NextResponse.json({
      today: { date: today, status: days.find(d => d.date === today)?.status ?? null },
      month: { label: m.label, ...summary(thisMonth) },
      overall: summary(days),
      days: days.slice(0, 90),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
