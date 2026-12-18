import { NextRequest, NextResponse } from "next/server";
import { notifyParentMessage } from "@/lib/staffNotify";
import pool from "@/lib/db";
import { requireChild } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";
import { runMigrations } from "@/lib/migrate";

// Remarks & Complaints — same parent_messages table the web parent and teacher portals use.
export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    await runMigrations();
    const r = await pool.query(
      `SELECT id, subject, message, status, teacher_reply, replied_by, replied_at, created_at,
              sender, teacher_name, parent_response, parent_responded_at
       FROM parent_messages WHERE student_id = $1 ORDER BY created_at DESC`,
      [auth.value.child.id]
    );
    return NextResponse.json({ messages: r.rows });
  } catch (e: any) {
    return serverError(e);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const { phone, child } = auth.value;
    if (!child.class_teacher_name) {
      return NextResponse.json({ error: "Class teacher is not assigned for the class." }, { status: 400 });
    }
    const b = await req.json();
    const subject = String(b.subject ?? "").trim();
    const message = String(b.message ?? "").trim().slice(0, 500);
    if (!subject || !message) return NextResponse.json({ error: "Subject and message are required" }, { status: 400 });
    const r = await pool.query(
      `INSERT INTO parent_messages (student_id, parent_phone, subject, message, status)
       VALUES ($1,$2,$3,$4,'pending') RETURNING id`,
      [child.id, phone, subject, message]
    );
    await notifyParentMessage(String(child.class), String(child.section), String(child.name), subject);
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return serverError(e);
  }
}
