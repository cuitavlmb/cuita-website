// Who may open a media file, and sending it (with Range support, so a video can be played and skipped through).
import fs from "node:fs";
import fsp from "node:fs/promises";
import { NextResponse } from "next/server";
import pool from "./db";
import { mediaPath, type MediaRow } from "./media";
import { withAudience, visibleToChildren } from "./eventAudience";

type Child = { id?: unknown; class?: unknown; section?: unknown; has_navodaya?: unknown };

/**
 * Staff see every file. A parent sees: homework media of a child's class + section, the media of events they may see
 * (never a Teachers/Staff-only event), and every gallery album.
 */
export async function parentMayView(m: MediaRow, children: Child[]): Promise<boolean> {
  if (m.owner === "gallery") return true;
  if (m.owner === "homework") {
    const hw = (await pool.query(`SELECT class_id, section FROM homework WHERE video_id=$1 OR audio_id=$1 LIMIT 1`, [m.id])).rows[0] as any;
    if (!hw) return false;
    return children.some(c => String(c.class) === String(hw.class_id) && String(c.section) === String(hw.section));
  }
  if (m.owner === "event") {
    const ev = (await pool.query(`SELECT * FROM school_events WHERE video_id=$1 LIMIT 1`, [m.id])).rows as any[];
    if (ev.length === 0) return false;
    return visibleToChildren(await withAudience(ev), children as any).length > 0;
  }
  return false;
}

/** Sends the file: the whole of it, or the byte range asked for (206). ?download=1 makes the browser save it. */
export async function sendMedia(m: MediaRow, rangeHeader: string | null, download: boolean): Promise<Response> {
  const file = mediaPath(m.file_name);
  let size: number;
  try { size = (await fsp.stat(file)).size; } catch { return NextResponse.json({ error: "This file is no longer available." }, { status: 404 }); }
  const headers: Record<string, string> = {
    "Content-Type": m.mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; media-src 'self'; img-src 'self'; sandbox",
  };
  if (download) {
    const name = String(m.original_name || m.file_name).replace(/["\\\r\n]/g, "_");
    headers["Content-Disposition"] = `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`;
  }
  const r = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader ?? "").trim());
  if (r && (r[1] || r[2])) {
    let start: number, end: number;
    if (r[1] === "") { const n = Number(r[2]); start = Math.max(0, size - n); end = size - 1; }      // the last n bytes
    else { start = Number(r[1]); end = r[2] ? Math.min(Number(r[2]), size - 1) : size - 1; }
    if (!(start <= end) || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const stream = fs.createReadStream(file, { start, end });
    return new Response(toWeb(stream), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(toWeb(fs.createReadStream(file)), { status: 200, headers: { ...headers, "Content-Length": String(size) } });
}

function toWeb(stream: fs.ReadStream): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      stream.on("data", chunk => controller.enqueue(typeof chunk === "string" ? new TextEncoder().encode(chunk) : new Uint8Array(chunk)));
      stream.on("end", () => controller.close());
      stream.on("error", e => controller.error(e));
    },
    cancel() { stream.destroy(); },
  });
}
