import { notifyStudents, notifyAllParents, notifyClass } from "@/lib/notify";
import { dbError } from "@/lib/dbErrors";
import { requireSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const b = await req.json();
    if (!b.reply || !b.repliedBy) {
      return NextResponse.json({ error: "Missing required fields: reply, repliedBy" }, { status: 400 });
    }
    // only the class teacher of the child's class and section may answer
    const own = await pool.query(
      `SELECT pm.id FROM parent_messages pm JOIN students s ON s.id = pm.student_id
       JOIN class_teacher ct ON ct.class_id = s.class AND ct.section = s.section
       WHERE pm.id=$1 AND ct.teacher_id=$2`, [id, auth.session.teacherDbId]);
    if (own.rows.length === 0) return NextResponse.json({ error: "Not your message" }, { status: 403 });
    const row = (await pool.query(`SELECT sender FROM parent_messages WHERE id=$1`, [id])).rows[0] as { sender?: string } | undefined;
    if (row?.sender === "teacher") return NextResponse.json({ error: "This is your own message: the parent responds to it." }, { status: 400 });
    await pool.query(
      `UPDATE parent_messages SET teacher_reply=$1, status='responded', replied_by=$2, replied_at=CURRENT_TIMESTAMP WHERE id=$3`,
      [String(b.reply).slice(0, 5000), auth.session.name, id]
    );
    const pm = (await pool.query(`SELECT student_id, subject FROM parent_messages WHERE id=$1`, [id])).rows[0] as any;
    if (pm) await notifyStudents([{ studentId: Number(pm.student_id), type: "reply", title: "The teacher replied",
      body: `Reply to your message "${String(pm.subject).slice(0, 60)}" about {name}.`, key: `reply-${id}` }]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
