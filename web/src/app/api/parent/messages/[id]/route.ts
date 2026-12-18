import { NextRequest, NextResponse } from "next/server";
import { notifyParentReply } from "@/lib/staffNotify";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";
import { requireSession } from "@/lib/auth";
import { getParentChildren } from "@/lib/parentScope";

// A parent answers a remark / complaint the class teacher wrote about their child. One response per message.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireSession(req, ["parent"]);
    if (!auth.ok) return auth.response;
    await runMigrations();
    const { id } = await params;
    const b = await req.json().catch(() => ({}));
    const response = String(b.response ?? "").trim();
    if (!response) return NextResponse.json({ error: "Missing required field: response" }, { status: 400 });
    if (response.length > 5000) return NextResponse.json({ error: "Response is too long" }, { status: 400 });
    const row = (await pool.query(`SELECT id, student_id, sender FROM parent_messages WHERE id=$1`, [id])).rows[0] as any;
    const kids = await getParentChildren(auth.session.phone as string);
    if (!row || !kids.some((c: any) => String(c.id) === String(row.student_id))) return NextResponse.json({ error: "Not your child" }, { status: 403 });
    if (row.sender !== "teacher") return NextResponse.json({ error: "Only a message from the class teacher can be responded to." }, { status: 400 });
    const r = await pool.query(
      `UPDATE parent_messages SET parent_response=$1, status='responded', parent_responded_at=CURRENT_TIMESTAMP WHERE id=$2 AND parent_response IS NULL`,
      [response, id]);
    if (!r.rowCount) return NextResponse.json({ error: "Already responded." }, { status: 409 });
    const kid = kids.find((c: any) => String(c.id) === String(row.student_id)) as any;
    await notifyParentReply(id, String(kid?.name ?? "a student"));
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return dbError(e);
  }
}
