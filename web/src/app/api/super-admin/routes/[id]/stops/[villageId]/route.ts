import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type Ctx = { params: Promise<{ id: string; villageId: string }> };

// Detaches a village from this route (a village is on one route at most). Blocked if an active student is currently
// assigned via this exact route+drop_point, same as a village-wide delete.
export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id, villageId } = await params;
  try {
    const village = await pool.query(`SELECT name FROM villages WHERE id=$1`, [villageId]);
    if (village.rows.length === 0) return NextResponse.json({ error: "Village not found" }, { status: 404 });
    const villageName = (village.rows[0] as any).name;

    const assigned = await pool.query(
      `SELECT COUNT(*) as n FROM students WHERE has_transport=true AND is_active=true AND transport_route_id=$1
         AND (drop_village_id=$3 OR (drop_village_id IS NULL AND drop_point=$2))`,
      [id, villageName, villageId]
    );
    const n = parseInt((assigned.rows[0] as any).n, 10);
    if (n > 0) {
      return NextResponse.json({ error: `Cannot remove — ${n} student(s) are currently assigned to this stop on this route.` }, { status: 400 });
    }

    await pool.query(`DELETE FROM route_villages WHERE route_id=$1 AND village_id=$2`, [id, villageId]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
