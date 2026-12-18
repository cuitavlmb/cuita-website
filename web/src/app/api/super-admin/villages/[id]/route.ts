import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

// Renames/re-distances a village. Route attachment is a separate concern now
// (a village can be a stop on several routes at once) — see
// routes/[id]/stops for attaching/detaching.
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    const existing = await pool.query(`SELECT * FROM villages WHERE id=$1`, [id]);
    const village = existing.rows[0] as any;
    if (!village) return NextResponse.json({ error: "Village not found" }, { status: 404 });

    const name = b.name !== undefined ? String(b.name).trim() : village.name;
    const distanceKm = b.distanceKm !== undefined ? Number(b.distanceKm) : village.distance_km;
    if (!name) return NextResponse.json({ error: "Village name is required." }, { status: 400 });
    if (!distanceKm || distanceKm <= 0) return NextResponse.json({ error: "Enter a valid distance in km." }, { status: 400 });

    await pool.query(`UPDATE villages SET name=$1, distance_km=$2 WHERE id=$3`, [name, distanceKm, id]);
    // students keep the village name as text for display: keep it in step with a rename
    if (name !== village.name) {
      await pool.query(`UPDATE students SET drop_point=$1 WHERE drop_village_id=$2`, [name, id]);
    }

    // van_fee is a per-student snapshot (distanceKm × rate) taken once when a drop
    // point is assigned — it never re-reads the village's distance afterward, so a
    // distance change leaves every already-assigned student's van_fee stale unless
    // re-synced here. Matched on students.drop_village_id.
    if (distanceKm !== village.distance_km) {
      const rateRow = await pool.query(`SELECT value FROM system_settings WHERE key='transport_rate_per_km'`);
      const rate = Number((rateRow.rows[0] as any)?.value) || 0;
      const newVanFee = Math.round(distanceKm * rate);
      await pool.query(
        `UPDATE students SET van_fee=$1
         WHERE drop_village_id=$2 AND has_transport=true AND is_active=true`,
        [newVanFee, id]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

// Deleting a village cascade-deletes its route_villages rows (every route it's
// a stop on). Blocked if any active student is currently assigned via any of
// those route+drop_point combos — they'd otherwise silently lose their stop.
export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const existing = await pool.query(`SELECT * FROM villages WHERE id=$1`, [id]);
    const village = existing.rows[0] as any;
    if (!village) return NextResponse.json({ error: "Village not found" }, { status: 404 });

    const assigned = await pool.query(
      `SELECT COUNT(*) as n FROM students s
       WHERE s.has_transport=true AND s.is_active=true AND s.drop_village_id=$1`,
      [id]
    );
    const n = parseInt((assigned.rows[0] as any).n, 10);
    if (n > 0) {
      return NextResponse.json({ error: `Cannot delete — ${n} student(s) are assigned to this village.` }, { status: 400 });
    }

    await pool.query(`DELETE FROM villages WHERE id=$1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
