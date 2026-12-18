import { dbError, safeMessage } from "@/lib/dbErrors";
import { notifyParentMessage } from "@/lib/staffNotify";
import { requireSession } from "@/lib/auth";
import { getParentChildren } from "@/lib/parentScope";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await requireSession(req, ["parent"]);
    if (!auth.ok) return auth.response;
    const phone = auth.session.phone as string;
    const studentId = searchParams.get("studentId");
    if (!studentId) return NextResponse.json({ error: "studentId required" }, { status: 400 });
    const kids = await getParentChildren(phone);
    if (!kids.some((c: any) => String(c.id) === String(studentId))) return NextResponse.json({ error: "Not your child" }, { status: 403 });
    const rows = await pool.query(
      `SELECT * FROM parent_messages WHERE student_id = $1 ORDER BY created_at DESC`,
      [studentId]
    );
    return NextResponse.json({ messages: rows.rows });
  } catch (e: any) {
    return NextResponse.json({ messages: [], error: safeMessage(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSession(req, ["parent"]);
    if (!auth.ok) return auth.response;
    const phone = auth.session.phone as string;
    const b = await req.json();
    if (!b.studentId || !b.subject || !b.message) {
      return NextResponse.json({ error: "Missing required fields: studentId, subject, message" }, { status: 400 });
    }
    const kids = await getParentChildren(phone);
    if (!kids.some((c: any) => String(c.id) === String(b.studentId))) return NextResponse.json({ error: "Not your child" }, { status: 403 });
    if (String(b.subject).length > 200 || String(b.message).length > 5000) return NextResponse.json({ error: "Subject or message is too long" }, { status: 400 });
    const r = await pool.query(
      `INSERT INTO parent_messages (student_id, parent_phone, subject, message, status)
       VALUES ($1,$2,$3,$4,'pending') RETURNING id`,
      [b.studentId, phone, b.subject, b.message]
    );
    const kid = kids.find((c: any) => String(c.id) === String(b.studentId)) as any;
    if (kid) await notifyParentMessage(String(kid.class), String(kid.section), String(kid.name), String(b.subject));
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return dbError(e);
  }
}
