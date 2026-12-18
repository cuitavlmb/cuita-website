import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { isDate, isMoney } from "@/lib/validate";
import { normalizeTime, schoolDate } from "@/lib/salary";
import { requireSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Expense reminders (super admin and accountant). A reminder starts on `remind_date`, alerts once a day at `remind_time`
// (India time) from `days_before` days before the Reminder Date (the due date) until that date, and stops when it is marked Paid or
// deleted. The timer is in src/lib/reminderScheduler.ts.
export async function GET() {
  try {
    await runMigrations();
    const rows = await pool.query(`SELECT * FROM expense_reminders ORDER BY CASE status WHEN 'Active' THEN 0 ELSE 1 END, remind_date DESC, id DESC`);
    return NextResponse.json({ reminders: rows.rows }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ reminders: [], error: safeMessage(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["superadmin", "accountant"]);
    if (!auth.ok) return auth.response;
    const b = await req.json().catch(() => ({}));
    if (!isDate(b.remindDate)) return NextResponse.json({ error: "Reminder date is required." }, { status: 400 });
    if (b.remindDate < schoolDate()) return NextResponse.json({ error: "Reminder date cannot be in the past." }, { status: 400 });
    if (!isMoney(b.amount) || !(Number(b.amount) > 0)) return NextResponse.json({ error: "Amount must be a number greater than zero." }, { status: 400 });
    const description = String(b.description ?? "").trim();
    if (!description) return NextResponse.json({ error: "Description is required." }, { status: 400 });
    if (description.length > 500) return NextResponse.json({ error: "Description must be 500 characters or fewer." }, { status: 400 });
    const before = Number(b.daysBefore);
    if (b.daysBefore === "" || b.daysBefore === null || b.daysBefore === undefined || !Number.isInteger(before) || before < 0 || before > 365) return NextResponse.json({ error: "Days before must be a whole number from 0 to 365 (0 = only on the reminder date)." }, { status: 400 });
    const time = normalizeTime(String(b.remindTime ?? ""));
    if (!time) return NextResponse.json({ error: "Enter the daily reminder time, for example 10:00 AM." }, { status: 400 });
    const r = await pool.query(
      `INSERT INTO expense_reminders (remind_date, amount, description, duration_days, days_before, remind_time, status, created_by, created_at)
       VALUES ($1,$2,$3,1,$4,$5,'Active',$6,$7) RETURNING id`,
      [b.remindDate, Math.round(Number(b.amount)), description, before, time, auth.session.name || "Admin", new Date().toISOString()]);
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: unknown) {
    return dbError(e);
  }
}
