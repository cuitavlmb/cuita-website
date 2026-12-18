import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { sniffImage } from "@/lib/imageSniff";

// Photos for students, teachers, and staff are all stored here, keyed by
// their own fixed id (STU-00001 / TCH-00001 / STF-00001 — the distinct
// prefixes never collide) — one shared directory, no DB column.
// Served through a Route Handler (not static /public) for the same reason
// as the CMS uploads: Next's static file server in `next start` doesn't
// reliably serve files written to public/ after the production build ran.
export const dynamic = "force-dynamic";

const MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

const ALLOWED_UPLOAD_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
};

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

function isValidPersonId(personId: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(personId);
}

function uploadsDir(): string {
  return path.join(process.cwd(), "public", "images", "uploads", "people");
}

async function findExistingFile(personId: string): Promise<string | null> {
  const dir = uploadsDir();
  let entries: string[];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return null;
  }
  const match = entries.find((f) => f.startsWith(`${personId}.`));
  return match ? path.join(dir, match) : null;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ personId: string }> }) {
  const { personId } = await params;
  if (!isValidPersonId(personId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const filePath = await findExistingFile(personId);
  if (!filePath) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ personId: string }> }) {
  const { personId } = await params;
  if (!isValidPersonId(personId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const ext = ALLOWED_UPLOAD_TYPES[file.type];
    if (!ext) {
      return NextResponse.json({ error: "Only JPEG or PNG images are allowed" }, { status: 400 });
    }
    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: "Photo must be 5MB or smaller" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const kind = sniffImage(buffer);
    if (kind !== "jpg" && kind !== "png") {
      return NextResponse.json({ error: "The file is not a real JPEG or PNG image" }, { status: 400 });
    }
    const dir = uploadsDir();
    await fs.mkdir(dir, { recursive: true });

    // Remove any existing photo for this person first (handles extension
    // changes on replace and guarantees exactly one file per person).
    const existing = await findExistingFile(personId);
    if (existing) {
      await fs.unlink(existing).catch(() => {});
    }

    await fs.writeFile(path.join(dir, `${personId}${kind === "png" ? ".png" : ".jpg"}`), buffer);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ personId: string }> }) {
  const { personId } = await params;
  if (!isValidPersonId(personId)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const existing = await findExistingFile(personId);
  if (existing) {
    await fs.unlink(existing).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
