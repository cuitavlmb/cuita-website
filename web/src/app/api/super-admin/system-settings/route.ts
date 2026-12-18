import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { academicYearLabel } from "@/config/school.config";

const DEFAULTS: Record<string, string> = {
  academic_year: academicYearLabel(),
};

async function ensureTable() {
  await pool.query(`CREATE TABLE IF NOT EXISTS system_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  for (const [key, value] of Object.entries(DEFAULTS))
    await pool.query(`INSERT INTO system_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING`, [key, value]);
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await pool.query(`SELECT key, value FROM system_settings`);
    const settings: Record<string, string> = {};
    for (const row of rows.rows as any[]) settings[row.key] = row.value;
    return NextResponse.json({ settings });
  } catch (e: any) { return NextResponse.json({ settings: {}, error: safeMessage(e) }); }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const { key, value } = await req.json();
    if (!key || value === undefined) return NextResponse.json({ error: "key and value required" }, { status: 400 });
    await pool.query(`INSERT INTO system_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [key, value]);

    // van_fee is a per-student snapshot (distanceKm × rate) taken once when a drop
    // point is assigned — it never re-reads the rate afterward, so a rate change
    // leaves every already-assigned student's van_fee stale unless re-synced here.
    if (key === "transport_rate_per_km") {
      const rate = Number(value) || 0;
      await pool.query(
        `UPDATE students SET van_fee = CAST(ROUND(v.distance_km * $1) AS INTEGER)
         FROM villages v
         WHERE v.id = students.drop_village_id
           AND students.has_transport = true AND students.is_active = true`,
        [rate]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) { return dbError(e); }
}
