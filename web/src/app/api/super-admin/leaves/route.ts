import { isDate } from "@/lib/validate";
import { notifyLeaveApplied } from "@/lib/staffNotify";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { getSession } from "@/lib/auth";
import { getParentChildren } from "@/lib/parentScope";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { leaveDays, readLeaveSession } from "@/lib/leaveSession";

export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const rows = await pool.query(`SELECT * FROM leave_applications ORDER BY applied_at DESC`);
    const sess = await getSession(req);
    let list = rows.rows as any[];
    if (sess?.role === "parent") {
      const kids = (await getParentChildren(sess.phone as string)).map((c: any) => Number(c.id));
      list = list.filter(l => l.applicant_type === "Student" && kids.includes(Number(l.applicant_id)));
    } else if (sess?.role === "teacher") {
      // own leave plus the students' requests; not other teachers' or staff leave
      list = list.filter(l => l.applicant_type === "Student" || (l.applicant_type === "Teacher" && Number(l.applicant_id) === Number(sess.teacherDbId)));
    }
    return NextResponse.json({ leaves: list });
  } catch (e: any) {
    return NextResponse.json({ leaves: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    if (!b.applicantId || !isDate(b.fromDate) || !isDate(b.toDate)) return NextResponse.json({ error: "Applicant and valid from/to dates are required." }, { status: 400 });
    if (b.toDate < b.fromDate) return NextResponse.json({ error: "The to-date cannot be before the from-date." }, { status: 400 });
    const ses = readLeaveSession(b.session ?? b.leaveSession, b.fromDate, b.toDate);
    if ("error" in ses) return NextResponse.json({ error: ses.error }, { status: 400 });
    const sess = await getSession(req);
    if (sess?.role === "parent") {
      const kids = (await getParentChildren(sess.phone as string)).map((c: any) => Number(c.id));
      if (b.applicantType && b.applicantType !== "Student") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
      if (!kids.includes(Number(b.applicantId))) return NextResponse.json({ error: "Not your child" }, { status: 403 });
      b.applicantType = "Student"; b.status = "Pending";
    } else if (sess?.role === "teacher") {
      if (b.applicantType !== "Teacher" || Number(b.applicantId) !== Number(sess.teacherDbId)) return NextResponse.json({ error: "You can only apply for your own leave" }, { status: 403 });
      b.status = "Pending";
    }
    const r = await pool.query(`
      INSERT INTO leave_applications (applicant_id, applicant_type, applicant_name, class_section, leave_type, from_date, to_date, total_days, leave_session, reason, status, applied_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,CURRENT_TIMESTAMP) RETURNING id
    `, [b.applicantId, b.applicantType||"Student", b.applicantName||"", b.classSection||null, b.leaveType||"Casual Leave", b.fromDate, b.toDate,
        leaveDays(b.fromDate, b.toDate, ses.session), ses.session, b.reason||"", b.status||"Pending"]);
    // "<class id>-<section>": the class id may itself contain a hyphen, so split at the LAST one
    const cs = String(b.classSection || ""); const cut = cs.lastIndexOf("-");
    const cls = cut > 0 ? cs.slice(0, cut) : cs; const sec = cut > 0 ? cs.slice(cut + 1) : "";
    await notifyLeaveApplied({ type: b.applicantType || "Student", applicantId: Number(b.applicantId), name: String(b.applicantName || ""), from: b.fromDate, to: b.toDate, classId: cls, section: sec, session: ses.session }, sess);
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return dbError(e);
  }
}
