import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb, UPLOAD_DIR } from "./db";

// Uploaded files: the type is decided from the first bytes, never from the name or what the phone claims.
// Files get random names and are served at /api/files/<name> (unguessable link, so Image widgets need no token).

export type Kind = "image" | "video" | "audio";
export const LIMITS: Record<Kind, number> = { image: 8 * 1024 * 1024, video: 60 * 1024 * 1024, audio: 10 * 1024 * 1024 };

export function sniff(buf: Buffer): { kind: Kind; ext: string; mime: string } | null {
  const a = (s: number, e: number) => buf.subarray(s, e).toString("ascii");
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { kind: "image", ext: "jpg", mime: "image/jpeg" };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { kind: "image", ext: "png", mime: "image/png" };
  if (a(0, 4) === "RIFF" && a(8, 12) === "WEBP") return { kind: "image", ext: "webp", mime: "image/webp" };
  if (a(4, 8) === "ftyp") {
    const brand = a(8, 12);
    if (/^(heic|heix|mif1|msf1)/.test(brand)) return { kind: "image", ext: "heic", mime: "image/heic" };
    if (/^M4A/.test(brand)) return { kind: "audio", ext: "m4a", mime: "audio/mp4" };
    if (/^(3gp|3g2)/.test(brand)) return { kind: "video", ext: "3gp", mime: "video/3gpp" };
    return { kind: "video", ext: "mp4", mime: "video/mp4" };
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { kind: "video", ext: "webm", mime: "video/webm" };
  if (a(0, 4) === "OggS") return { kind: "audio", ext: "ogg", mime: "audio/ogg" };
  if (a(0, 4) === "RIFF" && a(8, 12) === "WAVE") return { kind: "audio", ext: "wav", mime: "audio/wav" };
  if (a(0, 3) === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && (buf[1] & 0x06) !== 0)) return { kind: "audio", ext: "mp3", mime: "audio/mpeg" };
  if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return { kind: "audio", ext: "aac", mime: "audio/aac" };
  if (a(0, 6) === "#!AMR\n") return { kind: "audio", ext: "amr", mime: "audio/amr" };
  return null;
}

export interface SavedUpload { id: number; kind: Kind; url: string; mime: string; size: number }

export const fileUrl = (filename: string) => `/api/files/${filename}`;

/** Store a file; `want` limits which kinds are accepted (e.g. chat voice note = audio). */
export function saveUpload(buf: Buffer, owner: { userId?: number; adminId?: number }, want?: Kind[], opts?: { asAudio?: boolean }): SavedUpload | { error: string } {
  let t = sniff(buf);
  // Android voice recordings are AAC in an MP4 container (brand isom/mp42), which looks like a video. The app marks them.
  if (t && opts?.asAudio && t.kind === "video" && t.ext !== "webm") t = { kind: "audio", ext: "m4a", mime: "audio/mp4" };
  if (!t) return { error: "This file type is not supported. Send a photo (JPG/PNG), an MP4 video or a voice note." };
  if (want && !want.includes(t.kind)) return { error: `Please send a ${want.join(" or ")}.` };
  if (buf.length > LIMITS[t.kind]) return { error: `File is too big (max ${LIMITS[t.kind] / 1024 / 1024} MB for a ${t.kind}).` };
  const filename = `${crypto.randomBytes(16).toString("hex")}.${t.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), buf);
  const info = getDb().prepare(`INSERT INTO uploads (owner_user_id,owner_admin_id,kind,filename,mime,size) VALUES (?,?,?,?,?,?)`)
    .run(owner.userId ?? null, owner.adminId ?? null, t.kind, filename, t.mime, buf.length);
  return { id: Number(info.lastInsertRowid), kind: t.kind, url: fileUrl(filename), mime: t.mime, size: buf.length };
}

/** Upload rows owned by this user (ids the client gave us), in the given order. */
export function ownUploads(userId: number, ids: unknown): { id: number; kind: Kind }[] {
  if (!Array.isArray(ids)) return [];
  const q = getDb().prepare(`SELECT id,kind FROM uploads WHERE id=? AND owner_user_id=?`);
  const out: { id: number; kind: Kind }[] = [];
  for (const id of ids.slice(0, 20)) { const r = q.get(Number(id), userId) as { id: number; kind: Kind } | undefined; if (r && !out.some(o => o.id === r.id)) out.push(r); }
  return out;
}
