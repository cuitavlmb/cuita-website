import { NextRequest, NextResponse } from "next/server";
import { err, requireAdmin } from "@/lib/auth";
import { saveUpload } from "@/lib/media";

// Admin uploads an ad photo/video or an item picture.
export async function POST(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  let file: File | null = null;
  try { const f = (await req.formData()).get("file"); file = f instanceof File ? f : null; } catch { /* not multipart */ }
  if (!file) return err(400, "No file was sent.");
  const r = saveUpload(Buffer.from(await file.arrayBuffer()), { adminId: a.value.id }, ["image", "video"]);
  if ("error" in r) return err(400, r.error);
  return NextResponse.json(r, { status: 201 });
}
