import { safeMessage } from "@/lib/dbErrors";
import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";

export async function GET() {
  await runMigrations();
  try {
    const rows = await pool.query(`SELECT * FROM admission_enquiries ORDER BY created_at DESC`);
    return NextResponse.json({ enquiries: rows.rows });
  } catch (e: any) {
    return NextResponse.json({ enquiries: [], error: safeMessage(e) });
  }
}
