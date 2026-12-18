import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { runMigrations } from "@/lib/migrate";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";

// The bell of the parent website: the same notifications the parent app shows (fee reminders, events, marks, attendance ...),
// for the phone number of the logged-in parent only.
//   GET                      -> the latest 50 and how many are unread
//   POST { markRead: true }  -> marks them all read (POST { id } marks one)
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["parent"]);
    if (!auth.ok) return auth.response;
    const phone = String(auth.session.phone ?? "");
    const r = await pool.query(
      `SELECT id, type, title, body, student_id, created_at, read_at FROM notifications WHERE phone=$1 ORDER BY created_at DESC, id DESC LIMIT 50`, [phone]);
    const unread = await pool.query(`SELECT COUNT(*) AS n FROM notifications WHERE phone=$1 AND read_at IS NULL`, [phone]);
    return NextResponse.json({
      unread: Number((unread.rows[0] as any)?.n) || 0,
      notifications: (r.rows as any[]).map(n => ({
        id: Number(n.id), type: n.type, title: n.title, body: n.body,
        studentId: n.student_id == null ? null : Number(n.student_id), createdAt: n.created_at, read: n.read_at != null,
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ notifications: [], unread: 0, error: safeMessage(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["parent"]);
    if (!auth.ok) return auth.response;
    const phone = String(auth.session.phone ?? "");
    const b = await req.json().catch(() => ({}));
    if (b.id != null) await pool.query(`UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE id=$1 AND phone=$2 AND read_at IS NULL`, [Number(b.id), phone]);
    else await pool.query(`UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE phone=$1 AND read_at IS NULL`, [phone]);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
