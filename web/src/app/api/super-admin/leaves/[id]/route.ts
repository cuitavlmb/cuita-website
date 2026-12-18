import { notifyStudents, notifyAllParents, notifyClass } from "@/lib/notify";
import { notifyLeaveDecided } from "@/lib/staffNotify";
import { dbError } from "@/lib/dbErrors";
import { getSession } from "@/lib/auth";
import { getParentChildren } from "@/lib/parentScope";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    const sess = await getSession(req);
    if (!["Pending", "Approved", "Rejected"].includes(b.status || "Pending")) return NextResponse.json({ error: "Unknown status." }, { status: 400 });
    if (sess?.role === "teacher") {
      // a teacher may only approve or reject students' requests
      const l = await pool.query(`SELECT applicant_type FROM leave_applications WHERE id=$1`, [id]);
      if (l.rows[0]?.applicant_type !== "Student") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    }
    await pool.query(`
      UPDATE leave_applications SET status=$1, reviewed_by=$2, reviewed_at=CURRENT_TIMESTAMP, remarks=$3 WHERE id=$4
    `, [b.status||"Pending", b.reviewedBy||"Super Admin", b.remarks||null, id]);
    if (["Approved", "Rejected"].includes(b.status)) {
      const lv = (await pool.query(`SELECT applicant_type, applicant_id, from_date FROM leave_applications WHERE id=$1`, [id])).rows[0] as any;
      if (lv) await notifyLeaveDecided({ type: lv.applicant_type, applicantId: Number(lv.applicant_id), from: lv.from_date, status: String(b.status), remarks: b.remarks }, sess);
      if (lv?.applicant_type === "Student") {
        await notifyStudents([{ studentId: Number(lv.applicant_id), type: "leave", title: `Leave ${String(b.status).toLowerCase()}`,
          body: `The leave request of {name} for ${lv.from_date} was ${String(b.status).toLowerCase()}.${b.remarks ? " Remark: " + b.remarks : ""}`, key: `leave-${id}-${b.status}` }]);
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const sess = await getSession(req);
    if (sess?.role === "parent" || sess?.role === "teacher") {
      const l = (await pool.query(`SELECT applicant_type, applicant_id FROM leave_applications WHERE id=$1`, [id])).rows[0] as any;
      if (!l) return NextResponse.json({ ok: true });
      let mine = false;
      if (sess.role === "parent") mine = l.applicant_type === "Student" && (await getParentChildren(sess.phone as string)).some((c: any) => Number(c.id) === Number(l.applicant_id));
      else mine = l.applicant_type === "Teacher" && Number(l.applicant_id) === Number(sess.teacherDbId);
      if (!mine) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    }
    await pool.query(`DELETE FROM leave_applications WHERE id=$1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
