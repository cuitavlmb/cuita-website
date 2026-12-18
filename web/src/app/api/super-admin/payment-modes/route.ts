import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

// for_fee: shown in fee collection; for_expense: shown in expenditure form
const DEFAULTS = [
  { name: "Cash",         for_fee: true,  for_expense: true,  sort_order: 0 },
  { name: "UPI",          for_fee: true,  for_expense: true,  sort_order: 1 },
  { name: "Online",       for_fee: true,  for_expense: true,  sort_order: 2 },
  { name: "Cheque",       for_fee: true,  for_expense: true,  sort_order: 3 },
  { name: "DD",           for_fee: true,  for_expense: true,  sort_order: 4 },
  { name: "Bank Transfer",for_fee: false, for_expense: true,  sort_order: 5 },
];

async function ensureTable() {
  const count = await pool.query(`SELECT COUNT(*) AS count FROM payment_modes`);
  if (parseInt((count.rows[0] as any).count, 10) === 0) {
    for (const d of DEFAULTS)
      await pool.query(
        `INSERT INTO payment_modes (name, for_fee, for_expense, sort_order) VALUES ($1,$2,$3,$4) ON CONFLICT (name) DO NOTHING`,
        [d.name, d.for_fee, d.for_expense, d.sort_order]
      );
  }
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await pool.query(`SELECT name, for_fee, for_expense FROM payment_modes ORDER BY sort_order, id`);
    return NextResponse.json({ paymentModes: rows.rows });
  } catch (e: any) { return NextResponse.json({ paymentModes: [], error: safeMessage(e) }); }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const { name, for_fee = true, for_expense = true, sort_order = 99 } = await req.json();
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    await pool.query(
      `INSERT INTO payment_modes (name, for_fee, for_expense, sort_order) VALUES ($1,$2,$3,$4)
       ON CONFLICT (name) DO UPDATE SET for_fee=EXCLUDED.for_fee, for_expense=EXCLUDED.for_expense, sort_order=EXCLUDED.sort_order`,
      [name, for_fee, for_expense, sort_order]
    );
    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureTable();
    const { name } = await req.json();
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    await pool.query(`DELETE FROM payment_modes WHERE name = $1`, [name]);
    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}
