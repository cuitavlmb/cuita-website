import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getParentChildren } from "@/lib/parentScope";
import { getMedia, deleteMedia, canDeleteMedia, storageUsage } from "@/lib/media";
import { parentMayView, sendMedia } from "@/lib/mediaServe";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// GET  /api/media/[id]             play / show it (Range requests for videos);  ?download=1 saves it
// DELETE /api/media/[id]           the uploader, the super admin (anything) or an accountant (gallery) removes it
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await requireSession(req);
  if (!auth.ok) return auth.response;
  const m = await getMedia(Number((await params).id));
  if (!m) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (auth.session.role === "parent") {
    if (!(await parentMayView(m, await getParentChildren(String(auth.session.phone))))) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  } else if (auth.session.role === "content") {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }
  return sendMedia(m, req.headers.get("range"), new URL(req.url).searchParams.get("download") === "1");
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await requireSession(req);
  if (!auth.ok) return auth.response;
  const m = await getMedia(Number((await params).id));
  if (!m) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!canDeleteMedia(m, auth.session)) return NextResponse.json({ error: "Only the person who uploaded it (or the super admin) can delete it." }, { status: 403 });
  const freed = await deleteMedia(m.id);
  return NextResponse.json({ ok: true, freed, usage: await storageUsage() });
}
