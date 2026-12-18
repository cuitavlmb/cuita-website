import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { moveVillageToRoute } from "@/lib/transport";

type Ctx = { params: Promise<{ id: string }> };

// Makes a village a stop on this route. A village belongs to one route only, so if it was on another
// route it moves here, and every student who uses that drop point moves to this route's bus with it.
// GET ?villageId= previews the move (which route it is on now and how many students would move).
export async function GET(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const villageId = Number(new URL(req.url).searchParams.get("villageId"));
    if (!villageId) return NextResponse.json({ error: "villageId is required." }, { status: 400 });
    const cur = await pool.query(
      `SELECT r.id, r.route_no, r.route_name FROM route_villages rv JOIN routes r ON r.id = rv.route_id WHERE rv.village_id=$1 AND rv.route_id<>$2`,
      [villageId, id]
    );
    const n = await pool.query(`SELECT COUNT(*) AS n FROM students WHERE drop_village_id=$1 AND has_transport=1 AND is_active=1`, [villageId]);
    return NextResponse.json({ currentRoutes: cur.rows, students: parseInt(String((n.rows[0] as any).n), 10) });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    const villageId = Number(b.villageId);
    if (!villageId) return NextResponse.json({ error: "villageId is required." }, { status: 400 });

    const route = await pool.query(`SELECT id FROM routes WHERE id=$1`, [id]);
    if (route.rows.length === 0) return NextResponse.json({ error: "Route not found" }, { status: 404 });
    const village = await pool.query(`SELECT id FROM villages WHERE id=$1`, [villageId]);
    if (village.rows.length === 0) return NextResponse.json({ error: "Village not found" }, { status: 404 });

    const existing = await pool.query(`SELECT 1 FROM route_villages WHERE route_id=$1 AND village_id=$2`, [id, villageId]);
    if (existing.rows.length > 0) return NextResponse.json({ error: "This village is already a stop on this route." }, { status: 400 });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await moveVillageToRoute(client, villageId, Number(id));
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, movedStudents: result.moved, fromRouteIds: result.fromRouteIds });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}
