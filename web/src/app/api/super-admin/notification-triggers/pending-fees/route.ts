import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { pendingFeeRows } from "@/lib/pendingFees";
import { pendingFeeMessage } from "@/lib/notifyTriggers";
import { notifyStudents } from "@/lib/notify";
import { schoolDate } from "@/lib/salary";

export const dynamic = "force-dynamic";

/** "all" or empty = every class; a section only counts together with a class. */
const scopeOf = (cls: unknown, sec: unknown) => {
  const classId = String(cls ?? "").trim();
  const section = String(sec ?? "").trim();
  const hasClass = !!classId && classId !== "all";
  return { classId: hasClass ? classId : null, section: hasClass && section && section !== "all" ? section : null };
};

async function lastSent() {
  return ((await pool.query(`SELECT class_id, section, sent_count, sent_by, sent_at FROM notification_trigger_log WHERE event = 'pending-fee' ORDER BY id DESC LIMIT 1`)).rows[0] as any) ?? null;
}

// Trigger Notification > Pending Fee Reminder (super admin and accountant; the access rule is in src/lib/policy.ts).
//   GET  ?class=&section=   -> every active student of that scope with total, paid and pending fee
//   POST { class, section } -> notifies the parents of the students in that scope whose pending fee is above 0
export async function GET(req: NextRequest) {
  try {
    const q = new URL(req.url).searchParams;
    const rows = await pendingFeeRows(scopeOf(q.get("class"), q.get("section")));
    const due = rows.filter(r => r.pending > 0);
    return NextResponse.json({
      rows,
      summary: { students: rows.length, withDues: due.length, totalPending: due.reduce((a, r) => a + r.pending, 0), withApp: due.filter(r => r.hasApp).length },
      lastSent: await lastSent(),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ rows: [], error: safeMessage(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json().catch(() => ({}));
    const scope = scopeOf(b.class, b.section);
    const rows = await pendingFeeRows(scope);          // worked out again here: amounts are never taken from the browser
    const due = rows.filter(r => r.pending > 0);
    const reach = due.filter(r => r.hasParentPhone);
    const today = schoolDate();
    await notifyStudents(reach.map(r => ({ studentId: r.id, type: "fee" as const, ...pendingFeeMessage(r.pending, r.className, r.section), key: `fee-reminder-${r.id}-${today}` })));
    const who = await getSession(req);
    await pool.query(`INSERT INTO notification_trigger_log (event, class_id, section, sent_count, sent_by, sent_at) VALUES ('pending-fee',$1,$2,$3,$4,$5)`,
      [scope.classId, scope.section, reach.length, String(who?.name || who?.role || "Admin"), new Date().toISOString()]);
    return NextResponse.json({ ok: true, sent: reach.length, skippedNoDues: rows.length - due.length, skippedNoPhone: due.length - reach.length, lastSent: await lastSent() });
  } catch (e: unknown) {
    return dbError(e);
  }
}
