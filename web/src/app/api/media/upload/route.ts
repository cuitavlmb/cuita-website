import { NextRequest, NextResponse } from "next/server";
import { requireSession, type Role } from "@/lib/auth";
import { saveUpload, mediaInfo, uploaderOf, MediaError, type MediaKind, type MediaOwner } from "@/lib/media";

export const dynamic = "force-dynamic";

// POST /api/media/upload?owner=homework|event|gallery&kind=photo|video|audio&albumId=&name=&seconds=
// The file is the raw request body (not a form), streamed to disk so a 60 MB video is never held in memory.
//   homework: a teacher (video or voice note)     event: the super admin (video)     gallery: super admin / accountant
const WHO: Record<MediaOwner, { roles: Role[]; kinds: MediaKind[] }> = {
  homework: { roles: ["teacher", "superadmin"], kinds: ["video", "audio"] },
  event: { roles: ["superadmin"], kinds: ["video"] },
  gallery: { roles: ["superadmin", "accountant"], kinds: ["photo", "video"] },
};

export async function POST(req: NextRequest) {
  try {
    const q = new URL(req.url).searchParams;
    const owner = q.get("owner") as MediaOwner;
    const kind = q.get("kind") as MediaKind;
    const rule = WHO[owner];
    if (!rule) return NextResponse.json({ error: "owner must be homework, event or gallery." }, { status: 400 });
    if (!rule.kinds.includes(kind)) return NextResponse.json({ error: `A ${kind || "file"} cannot be added here.` }, { status: 400 });
    const auth = await requireSession(req, rule.roles);
    if (!auth.ok) return auth.response;
    const albumId = owner === "gallery" ? Number(q.get("albumId")) : null;
    if (owner === "gallery" && !(Number.isInteger(albumId) && albumId! > 0)) return NextResponse.json({ error: "Choose an album." }, { status: 400 });
    const len = Number(req.headers.get("content-length"));
    const seconds = q.get("seconds");
    const m = await saveUpload(req.body, Number.isFinite(len) && len > 0 ? len : null, {
      kind, owner, albumId, originalName: q.get("name") || undefined, uploadedBy: uploaderOf(auth.session),
      clientSeconds: seconds != null && seconds !== "" ? Number(seconds) : null,
    });
    return NextResponse.json({ ok: true, media: mediaInfo(m) });
  } catch (e: unknown) {
    if (e instanceof MediaError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[media] upload failed:", (e as Error)?.message);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
