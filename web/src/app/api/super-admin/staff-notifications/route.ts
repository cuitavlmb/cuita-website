import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError, safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";

// The office's bell list (super admin and accountant): reminder alerts, newest first.
export async function GET() {
  try {
    await runMigrations();
    const rows = await pool.query(`SELECT id, reminder_id, fire_date, title, body, is_read, created_at FROM staff_notifications WHERE audience='office' ORDER BY id DESC LIMIT 50`);
    const unread = (await pool.query(`SELECT COUNT(*) AS n FROM staff_notifications WHERE is_read = 0 AND audience='office'`)).rows[0]?.n ?? 0;
    return NextResponse.json({ notifications: rows.rows, unread: Number(unread) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ notifications: [], unread: 0, error: safeMessage(e) }, { status: 500 });
  }
}

// POST { markRead: true } marks every alert read.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json().catch(() => ({}));
    if (b.markRead !== true) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
    await pool.query(`UPDATE staff_notifications SET is_read = 1 WHERE is_read = 0 AND audience='office'`);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return dbError(e);
  }
}
