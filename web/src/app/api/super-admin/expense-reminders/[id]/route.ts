import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";

// PATCH { markPaid: true } stops the reminder (status Paid). DELETE removes it and its alerts.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await runMigrations();
    const { id } = await params;
    const b = await req.json().catch(() => ({}));
    if (b.markPaid !== true) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
    const found = await pool.query(`SELECT id, status FROM expense_reminders WHERE id = $1`, [Number(id)]);
    if (found.rows.length === 0) return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
    if (found.rows[0].status === "Paid") return NextResponse.json({ ok: true });
    await pool.query(`UPDATE expense_reminders SET status = 'Paid', paid_at = $1 WHERE id = $2`, [new Date().toISOString(), Number(id)]);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return dbError(e);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await runMigrations();
    const { id } = await params;
    const r = await pool.query(`DELETE FROM expense_reminders WHERE id = $1`, [Number(id)]);
    if (!r.rowCount) return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
    await pool.query(`DELETE FROM staff_notifications WHERE reminder_id = $1`, [Number(id)]);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return dbError(e);
  }
}
