import { dbError, safeMessage } from "@/lib/dbErrors";
import { SCHOOL } from "@/config/school.config";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const DEFAULTS = [
  { name: SCHOOL.shortName, school_type: "k10", sort_order: 0 },
];

// short code from the initials of the name (the column is required by the table)
const schoolCode = (name: string) => (name.split(/\s+/).map(w => w[0] || "").join("").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4) || "SCH");

async function ensureTable() {
  // Backfill correct sort order for known schools migrated from the old schema
  for (const d of DEFAULTS) {
    await pool.query(`UPDATE schools SET sort_order=$2 WHERE name=$1 AND sort_order=0`, [d.name, d.sort_order]);
  }
  const count = await pool.query(`SELECT COUNT(*) AS count FROM schools`);
  if (parseInt((count.rows[0] as any).count, 10) === 0) {
    for (const d of DEFAULTS) {
      await pool.query(
        `INSERT INTO schools (id, name, code, school_type, sort_order) VALUES ((SELECT COALESCE(MAX(id),0)+1 FROM schools), $1, $2, $3, $4) ON CONFLICT (name) DO NOTHING`,
        [d.name, schoolCode(d.name), d.school_type, d.sort_order]
      );
    }
  }
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await pool.query(`SELECT id, name, school_type, sort_order FROM schools ORDER BY sort_order`);
    return NextResponse.json({ schools: rows.rows });
  } catch (e: any) {
    return NextResponse.json({ schools: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const { name, school_type = "k10", sort_order = 99 } = await req.json();
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    await pool.query(
      `INSERT INTO schools (id, name, code, school_type, sort_order) VALUES ((SELECT COALESCE(MAX(id),0)+1 FROM schools), $1, $2, $3, $4)
       ON CONFLICT (name) DO UPDATE SET school_type=EXCLUDED.school_type, sort_order=EXCLUDED.sort_order`,
      [String(name).trim(), schoolCode(String(name)), school_type, sort_order]
    );
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureTable();
    const { name } = await req.json();
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
    await pool.query(`DELETE FROM schools WHERE name = $1`, [name]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
