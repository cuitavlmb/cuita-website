import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SCHOOL } from "@/config/school.config";
import { runMigrations } from "@/lib/migrate";

// route_ids comes back as a comma-joined string (SQLite GROUP_CONCAT) — the
// client splits it into number[]. A village can be a stop on several routes
// at once, so this is never just a single route_id.
export async function GET() {
  await runMigrations();
  try {
    const rows = await pool.query(
      `SELECT v.*, GROUP_CONCAT(rv.route_id) as route_ids
       FROM villages v
       LEFT JOIN route_villages rv ON rv.village_id = v.id
       GROUP BY v.id
       ORDER BY v.name`
    );
    return NextResponse.json({ villages: rows.rows });
  } catch (e: any) {
    return NextResponse.json({ villages: [], error: safeMessage(e) });
  }
}

// Creates a standalone village — no route required. It starts with no route
// attachments until one or more routes "add" it as a stop (routes/[id]/stops).
export async function POST(req: NextRequest) {
  await runMigrations();
  try {
    const b = await req.json();
    const name = (b.name || "").trim();
    const distanceKm = Number(b.distanceKm);
    if (!name) return NextResponse.json({ error: "Village name is required." }, { status: 400 });
    if (!distanceKm || distanceKm <= 0) return NextResponse.json({ error: "Enter a valid distance in km." }, { status: 400 });

    const dup = await pool.query(`SELECT id FROM villages WHERE LOWER(name)=LOWER($1)`, [name]);
    if (dup.rows.length > 0) return NextResponse.json({ error: `"${name}" already exists.` }, { status: 400 });

    const now = new Date().toISOString();
    const createdBy = b.createdBy || "Super Admin";
    const r = await pool.query(
      `INSERT INTO villages (name, distance_km, route_id, school, created_by, created_at) VALUES ($1,$2,NULL,$3,$4,$5) RETURNING id`,
      [name, distanceKm, b.school || SCHOOL.shortName, createdBy, now]
    );
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return dbError(e);
  }
}
