import { safeMessage } from "@/lib/dbErrors";
import { schoolDate } from "@/config/school.config";
import { requireSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { getParentChildren } from "@/lib/parentScope";
import { mediaInfoById } from "@/lib/media";

// Read-only: returns the homework for a parent's child's class+section on a given
// date (defaults to today). Ownership is verified via the guardian phone — a parent
// can only ever read their own child's class, never another class.
export async function GET(req: NextRequest) {
  await runMigrations();
  try {
    const { searchParams } = new URL(req.url);
    const auth = await requireSession(req, ["parent"]);
    if (!auth.ok) return auth.response;
    const phone = auth.session.phone as string;
    const studentId = searchParams.get("studentId");
    const date = searchParams.get("date") || schoolDate();

    if (!studentId) {
      return NextResponse.json({ error: "studentId required" }, { status: 400 });
    }

    const children = await getParentChildren(phone);
    const child = children.find((c: any) => String(c.id) === String(studentId));
    if (!child) {
      return NextResponse.json({ error: "Not your child" }, { status: 403 });
    }

    const rows = await pool.query(
      `SELECT subject, content, image, video_id, audio_id, assigned_by, updated_at FROM homework
       WHERE date=$1 AND class_id=$2 AND section=$3 ORDER BY subject`,
      [date, child.class, child.section]
    );
    const homework = [];
    for (const r of rows.rows as any[]) homework.push({
      subject: r.subject,
      content: r.content,
      image: r.image ?? null,
      video: await mediaInfoById(r.video_id),
      audio: await mediaInfoById(r.audio_id),
      assignedBy: r.assigned_by,
      updatedAt: r.updated_at,
    });
    return NextResponse.json({ homework, date });
  } catch (e: any) {
    return NextResponse.json({ homework: [], error: safeMessage(e) }, { status: 500 });
  }
}
