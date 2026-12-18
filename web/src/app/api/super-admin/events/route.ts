import { notifyEventChanged } from "@/lib/staffNotify";
import { getSession } from "@/lib/auth";
import { isDate } from "@/lib/validate";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { normalizeAudience, readAudienceType, saveAudience, withAudience, visibleToChildren, notifyEventAudience } from "@/lib/eventAudience";
import { runMigrations } from "@/lib/migrate";
import { getParentChildren } from "@/lib/parentScope";
import { claimMedia, mediaInfoById } from "@/lib/media";

// Staff see every event (with who it is for). A parent sees "All" events and those for their children's classes, never staff-only ones.
export async function GET(req: NextRequest) {
  try {
    const rows = await pool.query(`SELECT * FROM school_events ORDER BY event_date DESC`);
    let events = await withAudience(rows.rows as any[]);
    const who = await getSession(req);
    if (who?.role === "parent") events = visibleToChildren(events, who.phone ? await getParentChildren(who.phone) : []);
    const withVideo = [];
    for (const e of events as any[]) withVideo.push({ ...e, video: await mediaInfoById(e.video_id) });
    return NextResponse.json({ events: withVideo });
  } catch (e: any) {
    return NextResponse.json({ events: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (!isDate(b.eventDate)) return NextResponse.json({ error: "A valid event date is required (YYYY-MM-DD)." }, { status: 400 });
    await runMigrations();
    const kind = readAudienceType(b.audienceType, normalizeAudience(b.audience));
    if ("error" in kind) return NextResponse.json({ error: kind.error }, { status: 400 });
    const audience = kind.type === "classes" ? normalizeAudience(b.audience) : [];   // All and staff-only keep no class rows
    const client = await pool.connect();
    let id: number;
    try {
      await client.query("BEGIN");
      const r = await client.query(`
        INSERT INTO school_events (title, description, event_date, event_type, venue, invitation_image, is_completed, messages_sent, created_by, audience_type, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CURRENT_TIMESTAMP) RETURNING id
      `, [b.title||"", b.description||"", b.eventDate, b.eventType||"Other", b.venue||"", b.invitationImage||null, b.isCompleted||false, b.messagesSent||false, b.createdBy||"Super Admin", kind.type]);
      id = Number(r.rows[0].id);
      await saveAudience(client, id, audience);
      if (b.isCompleted) await client.query(`UPDATE school_events SET completed_at=$1 WHERE id=$2`, [new Date().toISOString(), id]);
      await client.query("COMMIT");
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
    const r = { rows: [{ id }] };
    // the event video, uploaded first through /api/media/upload
    if (b.videoId != null && b.videoId !== "") {
      const v = await claimMedia(b.videoId, "event", "video", id);
      if (v) await pool.query(`UPDATE school_events SET video_id=$1 WHERE id=$2`, [v, id]);
    }
    await notifyEventAudience(kind.type, audience, { type: "event", title: "New event",
      body: `${b.title || "An event"} on ${b.eventDate}${b.venue ? " at " + b.venue : ""}.`, key: `event-${r.rows[0].id}` });
    await notifyEventChanged(String(b.title || "An event"), String(b.eventDate), "added", await getSession(req));
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return dbError(e);
  }
}
