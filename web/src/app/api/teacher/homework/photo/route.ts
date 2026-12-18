import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { sniffImage } from "@/lib/imageSniff";
import { requireSession } from "@/lib/auth";

const MAX_BYTES = 5 * 1024 * 1024;

// A teacher's homework picture. Only real JPEG or PNG files up to 5 MB, stored under a name the server chooses.
// (/api/content/upload stays for the office; a teacher gets this narrower route.)
export async function POST(req: NextRequest) {
  try {
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") return NextResponse.json({ error: "No file provided" }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image must be 5MB or smaller" }, { status: 413 });
    const buffer = Buffer.from(await file.arrayBuffer());
    const kind = sniffImage(buffer);
    if (kind !== "jpg" && kind !== "png") return NextResponse.json({ error: "Only JPEG and PNG images are allowed" }, { status: 400 });
    const fileName = `hw-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${kind}`;
    const uploadsDir = path.join(process.cwd(), "public", "images", "uploads");
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, fileName), buffer);
    return NextResponse.json({ url: `/api/content/uploads/${fileName}` });
  } catch {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
