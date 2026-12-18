import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const DEFAULTS = ["Sick Leave","Casual Leave","Emergency Leave","Annual Leave","Maternity Leave","Other"];

async function ensureTable() {
  const count = await pool.query(`SELECT COUNT(*) AS count FROM leave_types`);
  if (parseInt((count.rows[0] as any).count, 10) === 0) {
    for (let i = 0; i < DEFAULTS.length; i++)
      await pool.query(`INSERT INTO leave_types (name, sort_order) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING`, [DEFAULTS[i], i]);
  }
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await pool.query(`SELECT name FROM leave_types ORDER BY sort_order, id`);
    return NextResponse.json({ leaveTypes: rows.rows.map((r: any) => r.name) });
  } catch (e: any) { return NextResponse.json({ leaveTypes: [], error: safeMessage(e) }); }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const { name, sort_order = 99 } = await req.json();
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    await pool.query(`INSERT INTO leave_types (name, sort_order) VALUES ($1,$2) ON CONFLICT (name) DO UPDATE SET sort_order=EXCLUDED.sort_order`, [name, sort_order]);
    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureTable();
    const { name } = await req.json();
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    await pool.query(`DELETE FROM leave_types WHERE name = $1`, [name]);
    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}
