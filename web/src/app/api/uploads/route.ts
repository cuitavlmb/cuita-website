import { NextRequest, NextResponse } from "next/server";
import { err, requireUser } from "@/lib/auth";
import { saveUpload } from "@/lib/media";

// The app uploads each photo/video/voice note first (multipart field "file"), then sends the returned ids with the post or message.
export async function POST(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  if (Number(req.headers.get("content-length") || 0) > 62 * 1024 * 1024) return err(413, "File is too big (max 60 MB).");
  let file: File | null = null;
  try { const f = (await req.formData()).get("file"); file = f instanceof File ? f : null; } catch { /* not multipart */ }
  if (!file) return err(400, "No file was sent.");
  // ?as=audio: a voice note (its MP4 container must not be taken for a video)
  const r = saveUpload(Buffer.from(await file.arrayBuffer()), { userId: a.value.id }, undefined, { asAudio: req.nextUrl.searchParams.get("as") === "audio" });
  if ("error" in r) return err(400, r.error);
  return NextResponse.json(r, { status: 201 });
}
