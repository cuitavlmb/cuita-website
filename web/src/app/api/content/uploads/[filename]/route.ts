import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";

// Content Manager uploads are written to public/images/uploads/ at runtime,
// after the production build already ran. Next's static file server in
// `next start` only reliably serves files that existed at build time — files
// added later fall through to a cached "not found" page instead (confirmed:
// the response for a freshly-uploaded file came back as a cached text/html
// 404, not the actual image, even though the file existed on disk). Reading
// the file directly in a Route Handler sidesteps that entirely, since Route
// Handlers always run fresh per request.
export const dynamic = "force-dynamic";

const MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

export async function GET(_req: NextRequest, { params }: { params: Promise<{ filename: string }> }) {
  const { filename } = await params;

  // Reject any path traversal — this must resolve to a plain filename inside uploads/.
  if (filename.includes("/") || filename.includes("\\") || filename.includes("..")) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const filePath = path.join(process.cwd(), "public", "images", "uploads", filename);

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
        // even if a hostile file ever got in, the browser must not run it as a page
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
        ...(ext === ".svg" ? { "Content-Disposition": "attachment" } : {}),
      },
    });
  } catch {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }
}
