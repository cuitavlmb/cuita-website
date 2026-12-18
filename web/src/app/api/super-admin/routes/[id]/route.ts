import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { schoolDate, SCHOOL } from "@/config/school.config";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    const now = schoolDate();
    const editedBy = b.editedBy || "Super Admin";
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // Villages (route stops) are owned by the villages table now — this route
      // never reads/writes `areas`, that legacy column is left untouched.
      await client.query(`
        UPDATE routes SET route_no=$1, route_name=$2, bus_number=$3, driver_name=$4, driver_phone=$5, driver_salary=$6, total_seats=$7, monthly_fee=$8, school=$9, last_edited_by=$10, last_edited_at=$11
        WHERE id=$12
      `, [b.routeNo||"", b.routeName||"", b.busNumber||"", b.driverName||"", b.driverPhone||"", b.driverSalary||0, b.totalSeats||0, b.monthlyFee||0, b.school||SCHOOL.shortName, editedBy, now, id]);
      if (b.changes) {
        await client.query(`INSERT INTO edit_history (entity_type, entity_id, timestamp, edited_by, changes) VALUES ('route',$1,CURRENT_TIMESTAMP,$2,$3)`, [id, editedBy, b.changes]);
      }
      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await pool.query(`DELETE FROM routes WHERE id=$1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
