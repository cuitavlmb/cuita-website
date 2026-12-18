import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const DEFAULTS = ["Cultural","Academic","Sports","Examination","Holiday","Meeting","Workshop","Other"];

async function ensureTable() {
  const count = await pool.query(`SELECT COUNT(*) AS count FROM event_types`);
  if (parseInt((count.rows[0] as any).count, 10) === 0) {
    for (let i = 0; i < DEFAULTS.length; i++)
      await pool.query(`INSERT INTO event_types (name, sort_order) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING`, [DEFAULTS[i], i]);
  }
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await pool.query(`SELECT name FROM event_types ORDER BY sort_order, id`);
    return NextResponse.json({ eventTypes: rows.rows.map((r: any) => r.name) });
  } catch (e: any) { return NextResponse.json({ eventTypes: [], error: safeMessage(e) }); }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const { name, sort_order = 99 } = await req.json();
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    await pool.query(`INSERT INTO event_types (name, sort_order) VALUES ($1,$2) ON CONFLICT (name) DO UPDATE SET sort_order=EXCLUDED.sort_order`, [name, sort_order]);
    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureTable();
    const { name } = await req.json();
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    await pool.query(`DELETE FROM event_types WHERE name = $1`, [name]);
    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}
