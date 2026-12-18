import { NextRequest, NextResponse } from "next/server";
import { schoolDate } from "@/config/school.config";
import pool from "@/lib/db";
import { requireChild } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";
import { appMediaInfoById } from "@/lib/media";

// Homework for the child's class+section on a given date (defaults to today) —
// same `homework` table and query shape as the web parent homework page.
export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const { child } = auth.value;

    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date") || schoolDate();

    const rows = await pool.query(
      `SELECT subject, content, image, video_id, audio_id, assigned_by, updated_at FROM homework
       WHERE date=$1 AND class_id=$2 AND section=$3 ORDER BY subject`,
      [date, child.class, child.section]
    );
    const homework = [];
    for (const r of rows.rows as any[]) homework.push({
      subject: r.subject,
      content: r.content,
      image: r.image || null,
      video: await appMediaInfoById(r.video_id),      // played and downloaded through /api/mobile/media (the app's login)
      audio: await appMediaInfoById(r.audio_id),
      assignedBy: r.assigned_by,
      updatedAt: r.updated_at,
    });
    return NextResponse.json({ homework, date });
  } catch (e: any) {
    return serverError(e);
  }
}
