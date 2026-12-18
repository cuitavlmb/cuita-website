import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireChild } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";

// status: "none" (no school transport) | "unassigned" (enabled, no route) | "assigned"
export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const { child } = auth.value;

    if (!child.has_transport) return NextResponse.json({ status: "none", studentName: child.name });

    const r = child.transport_route_id != null
      ? await pool.query(
          `SELECT id, route_no, route_name, bus_number, driver_name, driver_phone FROM routes WHERE id=$1`,
          [child.transport_route_id]
        )
      : { rows: [] as any[] };
    const route = r.rows[0] as any;
    if (!route) return NextResponse.json({ status: "unassigned", studentName: child.name });

    // Villages (route stops) live in their own table now, not routes.areas —
    // and a village can be a stop on several routes, so this goes through the
    // route_villages join rather than a single route_id column.
    const villagesRes = await pool.query(
      `SELECT v.name, v.distance_km FROM villages v
       JOIN route_villages rv ON rv.village_id = v.id
       WHERE rv.route_id=$1 ORDER BY v.name`,
      [route.id]
    );
    const areas = villagesRes.rows.map((v: any) => ({ name: v.name, distanceKm: Number(v.distance_km) }));

    const vanFee = Number(child.van_fee) || 0;
    const vanFeeDiscount = Number(child.van_fee_discount) || 0;
    return NextResponse.json({
      status: "assigned",
      studentName: child.name,
      route: {
        id: Number(route.id),
        routeNo: route.route_no ?? "",
        routeName: route.route_name ?? "",
        busNumber: route.bus_number ?? "",
        driverName: route.driver_name ?? "",
        driverPhone: route.driver_phone ?? "",
        areas,
      },
      dropPoint: child.drop_point ?? "",
      vanFee,
      vanFeeDiscount,
      netVanFee: vanFee - vanFeeDiscount,
    });
  } catch (e: any) {
    return serverError(e);
  }
}
