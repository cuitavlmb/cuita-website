import { dbError } from "@/lib/dbErrors";
import { notifyEventChanged } from "@/lib/staffNotify";
import { getSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { normalizeAudience, readAudienceType, saveAudience, type AudienceType } from "@/lib/eventAudience";
import { runMigrations } from "@/lib/migrate";
import { claimMedia, deleteMedia } from "@/lib/media";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await runMigrations();
    const b = await req.json();
    // who it is for: changed only when the form sent an audience or a type, so an older client keeps the event's audience
    let kind: { type: AudienceType } | null = null;
    if (b.audience !== undefined || b.audienceType !== undefined) {
      const cur = (await pool.query(`SELECT audience_type FROM school_events WHERE id=$1`, [id])).rows[0] as { audience_type?: AudienceType } | undefined;
      const r = readAudienceType(b.audienceType, normalizeAudience(b.audience), cur?.audience_type);
      if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
      kind = r;
    }
    const before = (await pool.query(`SELECT is_completed, completed_at, video_id FROM school_events WHERE id=$1`, [id])).rows[0] as any;
    // when it was marked Completed (its video is removed 7 days later); undoing Completed clears it
    const completed = !!b.isCompleted;
    const completedAt = !completed ? null : (before?.is_completed && before?.completed_at) ? before.completed_at : new Date().toISOString();
    // the event video: { videoId } from /api/media/upload; null removes it; left out keeps it
    let videoId: number | null = before?.video_id ? Number(before.video_id) : null;
    if ("videoId" in b) {
      const next = b.videoId == null || b.videoId === "" ? null : await claimMedia(b.videoId, "event", "video", Number(id));
      if (b.videoId != null && b.videoId !== "" && next == null) return NextResponse.json({ error: "That video could not be attached. Upload it again." }, { status: 400 });
      if (videoId && videoId !== next) await deleteMedia(videoId);
      videoId = next;
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`
        UPDATE school_events SET title=$1, description=$2, event_date=$3, event_type=$4, venue=$5, invitation_image=$6, is_completed=$7, messages_sent=$8,
          completed_at=$10, video_id=$11
        WHERE id=$9
      `, [b.title||"", b.description||"", b.eventDate, b.eventType||"Other", b.venue||"", b.invitationImage||null, completed, b.messagesSent||false, id, completedAt, videoId]);
      if (kind) {
        await client.query(`UPDATE school_events SET audience_type=$1 WHERE id=$2`, [kind.type, id]);
        await saveAudience(client, id, kind.type === "classes" ? normalizeAudience(b.audience) : []);
      }
      await client.query("COMMIT");
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
    await notifyEventChanged(String(b.title || "An event"), String(b.eventDate), "updated", await getSession(req));
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const v = (await pool.query(`SELECT video_id FROM school_events WHERE id=$1`, [id])).rows[0] as any;
    await pool.query(`DELETE FROM school_events WHERE id=$1`, [id]);
    if (v?.video_id) await deleteMedia(Number(v.video_id));   // its video goes with it
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
