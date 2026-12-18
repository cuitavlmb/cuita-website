import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { sniffImage } from "@/lib/imageSniff";

const MAX_BYTES = 5 * 1024 * 1024;

// Website / event images. Only real JPEG, PNG, GIF or WebP files up to 5 MB are stored, under a name the server
// chooses (the uploaded name is never used on disk). Login is checked by src/proxy.ts.
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Image must be 5MB or smaller" }, { status: 413 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const kind = sniffImage(buffer);
    if (!kind) {
      return NextResponse.json({ error: "Only JPEG, PNG, GIF or WebP images are allowed" }, { status: 400 });
    }

    const fileName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${kind}`;
    const uploadsDir = path.join(process.cwd(), "public", "images", "uploads");
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, fileName), buffer);

    return NextResponse.json({ url: `/api/content/uploads/${fileName}` });
  } catch {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
