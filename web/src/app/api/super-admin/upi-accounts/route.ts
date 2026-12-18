import { dbError, safeMessage } from "@/lib/dbErrors";
import { SCHOOL } from "@/config/school.config";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const DEFAULTS = SCHOOL.upiAccounts.map((u, i) => ({ label: u.label, school_name: u.schoolName, sort_order: i }));

async function ensureTable() {
  const count = await pool.query(`SELECT COUNT(*) AS count FROM upi_accounts`);
  if (parseInt((count.rows[0] as any).count, 10) === 0) {
    for (const d of DEFAULTS)
      await pool.query(`INSERT INTO upi_accounts (label, school_name, sort_order) VALUES ($1,$2,$3)`, [d.label, d.school_name, d.sort_order]);
  }
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await pool.query(`SELECT id, label, school_name FROM upi_accounts ORDER BY sort_order, id`);
    return NextResponse.json({ upiAccounts: rows.rows });
  } catch (e: any) { return NextResponse.json({ upiAccounts: [], error: safeMessage(e) }); }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const { label, school_name = "All", sort_order = 99 } = await req.json();
    if (!label) return NextResponse.json({ error: "label required" }, { status: 400 });
    await pool.query(`INSERT INTO upi_accounts (label, school_name, sort_order) VALUES ($1,$2,$3)`, [label, school_name, sort_order]);
    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureTable();
    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await pool.query(`DELETE FROM upi_accounts WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}
