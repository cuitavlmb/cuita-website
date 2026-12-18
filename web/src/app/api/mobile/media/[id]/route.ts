import { NextRequest, NextResponse } from "next/server";
import { requireParent } from "@/lib/mobileAuth";
import { getParentChildren } from "@/lib/parentScope";
import { getMedia } from "@/lib/media";
import { parentMayView, sendMedia } from "@/lib/mediaServe";

export const dynamic = "force-dynamic";

// The parent app's copy of GET /api/media/[id] (the app logs in with its own bearer token). Same rules: homework of the
// child's class, events the parent may see, the gallery. Range requests for videos; ?download=1 to save.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireParent(req);
  if (!auth.ok) return auth.response;
  const m = await getMedia(Number((await params).id));
  if (!m) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!(await parentMayView(m, await getParentChildren(auth.value.phone)))) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  return sendMedia(m, req.headers.get("range"), new URL(req.url).searchParams.get("download") === "1");
}
