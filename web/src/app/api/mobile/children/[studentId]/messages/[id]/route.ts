import { NextRequest, NextResponse } from "next/server";
import { notifyParentReply } from "@/lib/staffNotify";
import pool from "@/lib/db";
import { requireChild } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";

// The parent app answers a remark / complaint the class teacher wrote about this child. One response per message.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ studentId: string; id: string }> }) {
  try {
    const { studentId, id } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const b = await req.json().catch(() => ({}));
    const response = String(b.response ?? "").trim().slice(0, 5000);
    if (!response) return NextResponse.json({ error: "Response is required" }, { status: 400 });
    const row = (await pool.query(`SELECT id, sender FROM parent_messages WHERE id=$1 AND student_id=$2`, [id, auth.value.child.id])).rows[0] as any;
    if (!row) return NextResponse.json({ error: "Message not found" }, { status: 404 });
    if (row.sender !== "teacher") return NextResponse.json({ error: "Only a message from the class teacher can be responded to." }, { status: 400 });
    const r = await pool.query(
      `UPDATE parent_messages SET parent_response=$1, status='responded', parent_responded_at=CURRENT_TIMESTAMP WHERE id=$2 AND parent_response IS NULL`,
      [response, id]);
    if (!r.rowCount) return NextResponse.json({ error: "Already responded." }, { status: 409 });
    await notifyParentReply(id, String(auth.value.child.name));
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return serverError(e);
  }
}
