// Photos, videos and voice notes for homework, events and the gallery.
//   files     web/data/media/<name>   (outside public/: only served through /api/media/[id] after a login check)
//   records   media_files              (who uploaded it, what it belongs to, size, length)
//   limits    MEDIA_LIMITS in config/school.config.ts (video 60 MB / 10 min, voice note 10 MB / 5 min, photo 10 MB,
//             all media 3 GB, the gallery's Permanent Album 500 MB)
// The type is read from the file's first bytes and the length from the file's own header, never from the browser.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import pool from "./db";
import { runMigrations } from "./migrate";
import { sniffImage } from "./imageSniff";
import { MEDIA_LIMITS } from "@/config/school.config";
import type { Session } from "./auth";

export type MediaKind = "photo" | "video" | "audio";
export type MediaOwner = "homework" | "event" | "gallery";

export interface MediaRow {
  id: number; file_name: string; kind: MediaKind; mime: string; size_bytes: number; duration_sec: number | null;
  owner: MediaOwner; owner_id: number | null; album_id: number | null; original_name: string; uploaded_by: string; created_at: string;
}

export const mediaDir = () => process.env.MEDIA_DIR || path.join(process.cwd(), "data", "media");
export const mediaPath = (fileName: string) => path.join(mediaDir(), path.basename(fileName));
export const mediaUrl = (id: number | string) => `/api/media/${id}`;

/** "teacher:12", "accountant:3", "superadmin:superadmin" ... who uploaded a file. */
export const uploaderOf = (s: Session) =>
  `${s.role}:${s.role === "teacher" ? s.teacherDbId : s.role === "accountant" ? s.staffDbId : s.sub}`;

const fmtMB = (b: number) => `${(b / 1024 / 1024).toFixed(b >= 1024 * 1024 * 1024 ? 0 : 1)} MB`;
/** How full the storage is, as a whole %, capped at 100 (messages show only the %, never sizes). */
export const pctUsed = (used: number, limit: number) => (limit > 0 ? Math.min(100, Math.round((100 * used) / limit)) : 100);
export const fmtSize = (b: number) => (b >= 1024 * 1024 * 1024 ? `${(b / 1024 / 1024 / 1024).toFixed(2)} GB` : fmtMB(b));

// ── what a file is ──────────────────────────────────────────────────────────────────────────────────────────────────
export interface Sniffed { kind: MediaKind; mime: string; ext: string; mp4: boolean }

/** From the first bytes: JPEG/PNG photos, MP4/MOV video, M4A/MP4/WebM/Ogg/MP3 audio. `want` decides MP4 video vs audio. */
export function sniffMedia(head: Buffer, want: MediaKind): Sniffed | null {
  if (want === "photo") {
    const k = sniffImage(head);
    return k === "jpg" ? { kind: "photo", mime: "image/jpeg", ext: "jpg", mp4: false }
      : k === "png" ? { kind: "photo", mime: "image/png", ext: "png", mp4: false } : null;
  }
  const isFtyp = head.length >= 12 && head.subarray(4, 8).toString("latin1") === "ftyp";
  if (isFtyp) {
    const brand = head.subarray(8, 12).toString("latin1");
    if (want === "video") return brand === "qt  " ? { kind: "video", mime: "video/quicktime", ext: "mov", mp4: true } : { kind: "video", mime: "video/mp4", ext: "mp4", mp4: true };
    return { kind: "audio", mime: "audio/mp4", ext: "m4a", mp4: true };
  }
  if (want !== "audio") return null;
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return { kind: "audio", mime: "audio/webm", ext: "webm", mp4: false };
  if (head.length >= 4 && head.subarray(0, 4).toString("latin1") === "OggS") return { kind: "audio", mime: "audio/ogg", ext: "ogg", mp4: false };
  if (head.length >= 3 && head.subarray(0, 3).toString("latin1") === "ID3") return { kind: "audio", mime: "audio/mpeg", ext: "mp3", mp4: false };
  if (head.length >= 2 && head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return { kind: "audio", mime: "audio/mpeg", ext: "mp3", mp4: false };
  return null;
}

/** The length in seconds of an MP4 / MOV / M4A file, from its moov > mvhd box (null when it cannot be read). */
export async function mp4DurationSec(file: string): Promise<number | null> {
  const fh = await fsp.open(file, "r");
  try {
    const size = (await fh.stat()).size;
    const read = async (pos: number, len: number) => { const b = Buffer.alloc(len); const { bytesRead } = await fh.read(b, 0, len, pos); return b.subarray(0, bytesRead); };
    // walk the boxes from `start` to `end` and return the start/end of the first box of `type`
    const find = async (type: string, start: number, end: number): Promise<[number, number] | null> => {
      let pos = start;
      for (let guard = 0; pos + 8 <= end && guard < 10000; guard++) {
        const h = await read(pos, 16);
        if (h.length < 8) return null;
        let len = h.readUInt32BE(0);
        const t = h.subarray(4, 8).toString("latin1");
        let headerLen = 8;
        if (len === 1) { if (h.length < 16) return null; len = Number(h.readBigUInt64BE(8)); headerLen = 16; }
        else if (len === 0) len = end - pos;
        if (len < headerLen) return null;
        if (t === type) return [pos + headerLen, pos + len];
        pos += len;
      }
      return null;
    };
    const moov = await find("moov", 0, size);
    if (!moov) return null;
    const mvhd = await find("mvhd", moov[0], moov[1]);
    if (!mvhd) return null;
    const b = await read(mvhd[0], 32);
    const version = b[0];
    const timescale = version === 1 ? b.readUInt32BE(20) : b.readUInt32BE(12);
    const duration = version === 1 ? Number(b.readBigUInt64BE(24)) : b.readUInt32BE(16);
    if (!timescale) return null;
    return duration / timescale;
  } catch {
    return null;
  } finally {
    await fh.close();
  }
}

// ── storage used ────────────────────────────────────────────────────────────────────────────────────────────────────
export async function storageUsage() {
  await runMigrations();
  const all = (await pool.query(`SELECT COALESCE(SUM(size_bytes),0) AS b FROM media_files`)).rows[0] as any;
  const perm = (await pool.query(`SELECT COALESCE(SUM(m.size_bytes),0) AS b FROM media_files m JOIN gallery_albums a ON a.id = m.album_id WHERE a.is_permanent = 1`)).rows[0] as any;
  const totalLimit = Number(process.env.MEDIA_TOTAL_BYTES) || MEDIA_LIMITS.totalBytes;
  const permanentLimit = Number(process.env.MEDIA_PERMANENT_BYTES) || MEDIA_LIMITS.permanentAlbumBytes;
  return { used: Number(all.b) || 0, limit: totalLimit, permanentUsed: Number(perm.b) || 0, permanentLimit };
}

// ── receiving an upload ─────────────────────────────────────────────────────────────────────────────────────────────
export class MediaError extends Error { constructor(message: string, public status = 400) { super(message); } }

/**
 * Streams the request body to a temporary file, stopping as soon as it passes `maxBytes` (nothing is kept then).
 * Returns the temp path and the size.
 */
async function receive(body: ReadableStream<Uint8Array> | null, maxBytes: number, tooBig: string): Promise<{ tmp: string; size: number; head: Buffer }> {
  if (!body) throw new MediaError("No file was sent.");
  await fsp.mkdir(mediaDir(), { recursive: true });
  const tmp = path.join(mediaDir(), `.upload-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`);
  const out = fs.createWriteStream(tmp);
  let size = 0;
  const headParts: Buffer[] = [];
  let headLen = 0;
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new MediaError(tooBig, 413);
      if (headLen < 64) { headParts.push(Buffer.from(value.subarray(0, 64 - headLen))); headLen += Math.min(64, value.byteLength); }
      if (!out.write(value)) await new Promise<void>(r => out.once("drain", () => r()));
    }
    await new Promise<void>((res, rej) => out.end((e?: Error | null) => (e ? rej(e) : res())));
    return { tmp, size, head: Buffer.concat(headParts) };
  } catch (e) {
    try { await reader.cancel(); } catch { /* ignore */ }
    out.destroy();
    await fsp.rm(tmp, { force: true });
    throw e;
  }
}

export interface SaveOptions {
  kind: MediaKind; owner: MediaOwner; albumId?: number | null; originalName?: string; uploadedBy: string;
  /** a length the browser measured (only used for WebM / Ogg / MP3 voice notes, whose length is not in a fixed header) */
  clientSeconds?: number | null;
}

/** Checks and stores one uploaded file; returns the new media row. Throws MediaError with a message for the person. */
export async function saveUpload(body: ReadableStream<Uint8Array> | null, declaredLength: number | null, o: SaveOptions): Promise<MediaRow> {
  await runMigrations();
  const lim = o.kind === "video" ? MEDIA_LIMITS.video : o.kind === "audio" ? MEDIA_LIMITS.audio : MEDIA_LIMITS.photo;
  const label = o.kind === "video" ? "A video" : o.kind === "audio" ? "A voice note" : "A photo";
  const tooBig = `${label} can be at most ${fmtMB(lim.maxBytes)}.`;
  if (declaredLength != null && declaredLength > lim.maxBytes) throw new MediaError(tooBig, 413);

  // room left: everything together, and the Permanent Album on its own
  const usage = await storageUsage();
  let permanent = false;
  if (o.owner === "gallery") {
    const a = (await pool.query(`SELECT id, is_permanent FROM gallery_albums WHERE id=$1`, [o.albumId])).rows[0] as any;
    if (!a) throw new MediaError("That album does not exist.", 404);
    permanent = !!Number(a.is_permanent);
  }
  const roomFor = (n: number) => {
    if (usage.used + n > usage.limit) throw new MediaError(`Storage is full (${pctUsed(usage.used, usage.limit)}% used). Delete some photos or videos first.`, 507);
    if (permanent && usage.permanentUsed + n > usage.permanentLimit) throw new MediaError(`The Permanent Album is full (${pctUsed(usage.permanentUsed, usage.permanentLimit)}% used). Delete some of its photos or videos first.`, 507);
  };
  if (declaredLength != null) roomFor(declaredLength);

  const { tmp, size, head } = await receive(body, lim.maxBytes, tooBig);
  try {
    if (size === 0) throw new MediaError("The file is empty.");
    roomFor(size);
    const s = sniffMedia(head, o.kind);
    if (!s) throw new MediaError(o.kind === "video" ? "Only MP4 or MOV videos are allowed." : o.kind === "audio" ? "Only M4A, MP3, WebM or Ogg voice notes are allowed." : "Only JPEG or PNG photos are allowed.", 415);
    let seconds: number | null = null;
    if (o.kind !== "photo") {
      seconds = s.mp4 ? await mp4DurationSec(tmp) : (o.clientSeconds != null && Number.isFinite(o.clientSeconds) ? Number(o.clientSeconds) : null);
      const max = o.kind === "video" ? MEDIA_LIMITS.video.maxSeconds : MEDIA_LIMITS.audio.maxSeconds;
      if (seconds == null) throw new MediaError(`Could not read the length of this ${o.kind === "video" ? "video" : "voice note"}.`, 415);
      if (seconds > max + 0.5) throw new MediaError(`${label} can be at most ${max / 60} minutes long (this one is ${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s).`, 413);
    }
    const fileName = `${o.owner}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${s.ext}`;
    await fsp.rename(tmp, mediaPath(fileName));
    const original = String(o.originalName || `${o.kind}.${s.ext}`).replace(/[^\w.\- ()]/g, "_").slice(0, 120);
    const r = await pool.query(`
      INSERT INTO media_files (file_name, kind, mime, size_bytes, duration_sec, owner, owner_id, album_id, original_name, uploaded_by, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,NULL,$7,$8,$9,$10) RETURNING id`,
      [fileName, s.kind, s.mime, size, seconds, o.owner, o.owner === "gallery" ? o.albumId : null, original, o.uploadedBy, new Date().toISOString()]);
    return (await getMedia(Number(r.rows[0].id)))!;
  } catch (e) {
    await fsp.rm(tmp, { force: true });
    throw e;
  }
}

export async function getMedia(id: number): Promise<MediaRow | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  await runMigrations();
  return ((await pool.query(`SELECT * FROM media_files WHERE id=$1`, [id])).rows[0] as MediaRow) ?? null;
}

/** Removes the file and its row, and clears it from the homework or event that used it. */
export async function deleteMedia(id: number): Promise<number> {
  const m = await getMedia(id);
  if (!m) return 0;
  await pool.query(`UPDATE homework SET video_id = NULL WHERE video_id = $1`, [id]);
  await pool.query(`UPDATE homework SET audio_id = NULL WHERE audio_id = $1`, [id]);
  await pool.query(`UPDATE school_events SET video_id = NULL WHERE video_id = $1`, [id]);
  await pool.query(`DELETE FROM media_files WHERE id=$1`, [id]);
  await fsp.rm(mediaPath(m.file_name), { force: true });
  return Number(m.size_bytes) || 0;
}

/**
 * Links an uploaded file to its homework or event. Only a file of the right owner and kind that is not yet used elsewhere
 * (or already belongs to this same record) is accepted; returns the id, or null.
 */
export async function claimMedia(id: unknown, owner: "homework" | "event", kind: MediaKind, ownerId: number): Promise<number | null> {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return null;
  const m = await getMedia(n);
  if (!m || m.owner !== owner || m.kind !== kind || (m.owner_id != null && Number(m.owner_id) !== ownerId)) return null;
  await pool.query(`UPDATE media_files SET owner_id=$1 WHERE id=$2`, [ownerId, n]);
  return n;
}

/** The public shape sent to the screens. */
export const mediaInfo = (m: MediaRow | null | undefined) => m ? ({
  id: Number(m.id), kind: m.kind, mime: m.mime, size: Number(m.size_bytes), seconds: m.duration_sec == null ? null : Number(m.duration_sec),
  name: m.original_name, url: mediaUrl(m.id), downloadUrl: `${mediaUrl(m.id)}?download=1`, uploadedBy: m.uploaded_by, createdAt: m.created_at,
}) : null;

export async function mediaInfoById(id: unknown) {
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? mediaInfo(await getMedia(n)) : null;
}

/** The same for the parent app: its links go through /api/mobile/media (the app's own login). */
export async function appMediaInfoById(id: unknown) {
  const m = await mediaInfoById(id);
  return m ? { ...m, url: `/api/mobile/media/${m.id}`, downloadUrl: `/api/mobile/media/${m.id}?download=1` } : null;
}

/** May this person delete it? The uploader, the super admin, and for the gallery also an accountant. */
export function canDeleteMedia(m: MediaRow, s: Session): boolean {
  if (s.role === "superadmin") return true;
  if (m.owner === "gallery") return s.role === "accountant";
  return m.uploaded_by === uploaderOf(s);
}
