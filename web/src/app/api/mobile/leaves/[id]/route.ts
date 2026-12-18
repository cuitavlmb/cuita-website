import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { getParentChildren } from "@/lib/parentScope";
import { serverError } from "@/lib/mobileData";

// Withdraw a leave — only the parent's own child's, and only while still Pending.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const r = await pool.query(`SELECT applicant_id, applicant_type, status FROM leave_applications WHERE id=$1`, [id]);
    const leave = r.rows[0] as any;
    if (!leave) return NextResponse.json({ error: "Leave not found" }, { status: 404 });
    const children = await getParentChildren(auth.value.phone);
    if (leave.applicant_type !== "Student" || !children.some((c: any) => String(c.id) === String(leave.applicant_id))) {
      return NextResponse.json({ error: "Not your child's leave" }, { status: 403 });
    }
    if (leave.status !== "Pending") {
      return NextResponse.json({ error: "Only pending leaves can be withdrawn" }, { status: 400 });
    }
    await pool.query(`DELETE FROM leave_applications WHERE id=$1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return serverError(e);
  }
}
