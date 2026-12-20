import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { getDb, UPLOAD_DIR } from "@/lib/db";

// Serves an uploaded file. Supports Range requests so videos and voice notes can stream and seek.
export async function GET(req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(name)) return new Response("Not found", { status: 404 });
  const row = getDb().prepare(`SELECT mime,size FROM uploads WHERE filename=?`).get(name) as { mime: string; size: number } | undefined;
  const file = path.join(UPLOAD_DIR, name);
  if (!row || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
  const size = fs.statSync(file).size;
  const headers: Record<string, string> = { "content-type": row.mime, "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start); end = Math.min(size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    const stream = fs.createReadStream(file, { start, end });
    return new Response(stream as any, { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) } });
  }
  return new Response(fs.createReadStream(file) as any, { headers: { ...headers, "content-length": String(size) } });
}
