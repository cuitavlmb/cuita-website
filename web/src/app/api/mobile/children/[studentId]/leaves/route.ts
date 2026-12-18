import { NextRequest, NextResponse } from "next/server";
import { notifyLeaveApplied } from "@/lib/staffNotify";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { leaveDays, readLeaveSession } from "@/lib/leaveSession";
import { requireChild } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";

export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    await runMigrations();
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const r = await pool.query(
      `SELECT id, leave_type, from_date, to_date, total_days, leave_session, reason, status, applied_at, remarks
       FROM leave_applications
       WHERE applicant_type = 'Student' AND applicant_id = $1
       ORDER BY applied_at DESC`,
      [auth.value.child.id]
    );
    return NextResponse.json({
      leaves: (r.rows as any[]).map((l) => ({
        id: Number(l.id),
        leaveType: l.leave_type ?? "",
        fromDate: l.from_date ?? "",
        toDate: l.to_date ?? "",
        totalDays: Number(l.total_days) || 1,
        session: l.leave_session ?? "Full Day",
        reason: l.reason ?? "",
        status: l.status ?? "Pending",
        appliedAt: l.applied_at ?? "",
        remarks: l.remarks ?? null,
      })),
    });
  } catch (e: any) {
    return serverError(e);
  }
}

// Builds the same row the web ParentLeaves form sends: one-day Casual Leave, Pending; session = Full Day, Session 1 or Session 2.
export async function POST(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const { child } = auth.value;
    if (!child.class_teacher_name) {
      return NextResponse.json({ error: "Class teacher is not assigned for the class." }, { status: 400 });
    }
    await runMigrations();
    const b = await req.json();
    const date = String(b.date ?? "");
    const reason = String(b.reason ?? "").trim().slice(0, 500);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !reason) {
      return NextResponse.json({ error: "Leave date and reason are required" }, { status: 400 });
    }
    const ses = readLeaveSession(b.session, date, date);   // no session (older app) = full day
    if ("error" in ses) return NextResponse.json({ error: ses.error }, { status: 400 });
    const classSection = `${child.class}-${child.section}`; // same format the web parent portal stores
    const r = await pool.query(`
      INSERT INTO leave_applications (applicant_id, applicant_type, applicant_name, class_section, leave_type, from_date, to_date, total_days, leave_session, reason, status, applied_at)
      VALUES ($1,'Student',$2,$3,'Casual Leave',$4,$4,$5,$6,$7,'Pending',CURRENT_TIMESTAMP) RETURNING id
    `, [child.id, child.name, classSection, date, leaveDays(date, date, ses.session), ses.session, reason]);
    await notifyLeaveApplied({ type: "Student", applicantId: Number(child.id), name: String(child.name), from: date, to: date, classId: String(child.class), section: String(child.section), session: ses.session }, null);
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return serverError(e);
  }
}
