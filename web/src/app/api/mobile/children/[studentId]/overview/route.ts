import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireChild } from "@/lib/mobileAuth";
import { childSummary, serverError } from "@/lib/mobileData";
import { withAudience, visibleToChildren } from "@/lib/eventAudience";

// Everything the Dashboard home screen shows for one child.
export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const { child } = auth.value;

    let routeNo: string | null = null;
    if (child.has_transport && child.transport_route_id != null) {
      const r = await pool.query(`SELECT route_no FROM routes WHERE id=$1`, [child.transport_route_id]);
      routeNo = r.rows[0]?.route_no ?? null;
    }

    const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in server time
    const att = await pool.query(
      `SELECT ae.status FROM attendance_records ar
       JOIN attendance_entries ae ON ae.attendance_record_id = ar.id AND ae.student_id = $1
       WHERE ar.date = $2 AND ar.class_id = $3 AND ar.section = $4
       LIMIT 1`,
      [child.id, today, child.class, child.section]
    );

    const ev = await pool.query(
      `SELECT id, title, event_date, event_type, venue, invitation_image FROM school_events WHERE is_completed = 0 OR is_completed IS NULL`
    );
    // only events this child's parent may see ("All", or for this child's class)
    const upcoming = visibleToChildren(await withAudience(ev.rows as any[]), [child])
      .map((e) => ({ ...e, days: Math.ceil((new Date(e.event_date).getTime() - Date.now()) / 86400000) }))
      .filter((e) => e.days >= 0)
      .sort((a, b) => a.days - b.days)[0];

    return NextResponse.json({
      student: childSummary(child),
      transportRouteNo: routeNo,
      todayAttendance: att.rows[0]?.status ?? null,
      upcomingEvent: upcoming
        ? { id: upcoming.id, title: upcoming.title, eventDate: upcoming.event_date, eventType: upcoming.event_type, venue: upcoming.venue, invitationImage: upcoming.invitation_image ?? null, days: upcoming.days }
        : null,
    });
  } catch (e: any) {
    return serverError(e);
  }
}
