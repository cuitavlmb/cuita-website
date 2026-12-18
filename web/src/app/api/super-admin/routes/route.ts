import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { schoolDate, SCHOOL } from "@/config/school.config";

// Van fee is distance-based (each routes.areas stop is {name, distanceKm},
// multiplied by the single transport_rate_per_km system setting) — there is
// no more per-route/stop/class fee table to join in here.
const WITH_HISTORY = `
  SELECT r.*,
    COALESCE((SELECT COUNT(*) FROM students s WHERE s.transport_route_id=r.id AND s.has_transport=true AND s.is_active),0) AS occupied_seats,
    COALESCE((SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp) FROM edit_history eh WHERE eh.entity_type='route' AND eh.entity_id=r.id),'[]') AS edit_history
  FROM routes r ORDER BY r.route_no`;

function parseJSON<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== "string") return value as T;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

export async function GET() {
  try {
    const rows = await pool.query(WITH_HISTORY);
    const routes = (rows.rows as any[]).map((r) => ({
      ...r,
      areas: parseJSON(r.areas, []),
      edit_history: parseJSON(r.edit_history, []),
    }));
    return NextResponse.json({ routes });
  } catch (e: any) {
    return NextResponse.json({ routes: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const now = schoolDate();
    const createdBy = b.createdBy || "Super Admin";
    // Villages (route stops) are owned by the villages table now — this route
    // never reads/writes `areas`, that legacy column is left untouched/empty.
    const r = await pool.query(`
      INSERT INTO routes (route_no, route_name, bus_number, driver_name, driver_phone, driver_salary, total_seats, monthly_fee, areas, school, created_by, created_at, last_edited_by, last_edited_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'[]',$9,$10,$11,$12,$13) RETURNING id
    `, [b.routeNo||"", b.routeName||"", b.busNumber||"", b.driverName||"", b.driverPhone||"", b.driverSalary||0, b.totalSeats||0, b.monthlyFee||0, b.school||SCHOOL.shortName, createdBy, now, createdBy, now]);
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return dbError(e);
  }
}
