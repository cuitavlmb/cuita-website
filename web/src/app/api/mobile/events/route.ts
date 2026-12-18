import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";
import { withAudience, visibleToChildren } from "@/lib/eventAudience";
import { getParentChildren } from "@/lib/parentScope";
import { appMediaInfoById } from "@/lib/media";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const r = await pool.query(
      `SELECT id, title, description, event_date, event_type, venue, invitation_image, is_completed, video_id
       FROM school_events ORDER BY event_date DESC`
    );
    // only "All" events and those for this parent's children's classes
    const visible = visibleToChildren(await withAudience(r.rows as any[]), await getParentChildren(auth.value.phone));
    const videos = new Map<number, Awaited<ReturnType<typeof appMediaInfoById>>>();
    for (const e of visible as any[]) if (e.video_id) videos.set(Number(e.id), await appMediaInfoById(e.video_id));
    return NextResponse.json({
      events: visible.map((e: any) => ({
        video: videos.get(Number(e.id)) ?? null,
        id: Number(e.id),
        title: e.title ?? "",
        description: e.description ?? "",
        eventDate: e.event_date ?? "",
        eventType: e.event_type ?? "",
        venue: e.venue ?? "",
        invitationImage: e.invitation_image ?? null,
        isCompleted: !!e.is_completed,
      })),
    });
  } catch (e: any) {
    return serverError(e);
  }
}
