// Frees space on its own, once an hour (started by src/instrumentation-node.ts):
//   homework  the photo, video and voice note go 7 days after the homework date (the homework text stays)
//   events    the video goes 7 days after the event was marked Completed (the invitation photo stays)
//   gallery   each photo / video goes 30 days after it was uploaded, except in the Permanent Album; an album left
//             empty (and older than 30 days) goes too
//   unused    a file uploaded for homework or an event but never saved with it goes after 1 day
import fsp from "node:fs/promises";
import path from "node:path";
import pool from "./db";
import { runMigrations } from "./migrate";
import { deleteMedia, fmtSize } from "./media";
import { MEDIA_LIMITS } from "@/config/school.config";

const DAY = 86400000;
const ymd = (t: number) => new Date(t + 5.5 * 3600 * 1000).toISOString().slice(0, 10);   // the school's (India) date

export async function runMediaCleanup(now: Date = new Date()): Promise<{ files: number; bytes: number }> {
  await runMigrations();
  const t = now.getTime();
  let files = 0, bytes = 0;
  const drop = async (id: number) => { bytes += await deleteMedia(id); files++; };

  // homework older than 7 days: video and voice note, then the photo
  const hwBefore = ymd(t - MEDIA_LIMITS.homeworkKeepDays * DAY);
  const hw = (await pool.query(`SELECT id, image, video_id, audio_id FROM homework WHERE date < $1 AND (image IS NOT NULL OR video_id IS NOT NULL OR audio_id IS NOT NULL)`, [hwBefore])).rows as any[];
  for (const h of hw) {
    if (h.video_id) await drop(Number(h.video_id));
    if (h.audio_id) await drop(Number(h.audio_id));
    if (h.image) {
      const name = path.basename(String(h.image));
      if (/^hw-[A-Za-z0-9._-]+$/.test(name)) {
        const file = path.join(process.cwd(), "public", "images", "uploads", name);
        try { bytes += (await fsp.stat(file)).size; await fsp.rm(file, { force: true }); files++; } catch { /* already gone */ }
      }
      await pool.query(`UPDATE homework SET image = NULL WHERE id = $1`, [h.id]);
    }
  }
  // any homework media left over (e.g. the homework row was deleted)
  for (const m of (await pool.query(`SELECT id FROM media_files WHERE owner='homework' AND owner_id IS NOT NULL AND owner_id NOT IN (SELECT id FROM homework)`)).rows as any[]) await drop(Number(m.id));

  // event videos 7 days after the event was marked Completed
  const evBefore = new Date(t - MEDIA_LIMITS.eventVideoKeepDays * DAY).toISOString();
  for (const e of (await pool.query(`SELECT video_id FROM school_events WHERE video_id IS NOT NULL AND is_completed = 1 AND completed_at IS NOT NULL AND completed_at < $1`, [evBefore])).rows as any[]) await drop(Number(e.video_id));
  for (const m of (await pool.query(`SELECT id FROM media_files WHERE owner='event' AND owner_id IS NOT NULL AND owner_id NOT IN (SELECT id FROM school_events)`)).rows as any[]) await drop(Number(m.id));

  // gallery items older than 30 days (never the Permanent Album), then empty old albums
  const galBefore = new Date(t - MEDIA_LIMITS.galleryKeepDays * DAY).toISOString();
  for (const m of (await pool.query(`SELECT m.id FROM media_files m JOIN gallery_albums a ON a.id = m.album_id WHERE a.is_permanent = 0 AND m.created_at < $1`, [galBefore])).rows as any[]) await drop(Number(m.id));
  await pool.query(`DELETE FROM gallery_albums WHERE is_permanent = 0 AND created_at < $1 AND id NOT IN (SELECT album_id FROM media_files WHERE album_id IS NOT NULL)`, [galBefore]);
  for (const m of (await pool.query(`SELECT id FROM media_files WHERE owner='gallery' AND (album_id IS NULL OR album_id NOT IN (SELECT id FROM gallery_albums))`)).rows as any[]) await drop(Number(m.id));

  // uploaded for homework / an event but never saved with it
  const unusedBefore = new Date(t - DAY).toISOString();
  for (const m of (await pool.query(`SELECT id FROM media_files WHERE owner IN ('homework','event') AND owner_id IS NULL AND created_at < $1`, [unusedBefore])).rows as any[]) await drop(Number(m.id));

  if (files) console.log(`[media] clean-up removed ${files} file(s), freed ${fmtSize(bytes)}`);
  return { files, bytes };
}

const g = globalThis as typeof globalThis & { _mediaCleanupTimer?: ReturnType<typeof setInterval> };

export function startMediaCleanupTimer() {
  if (g._mediaCleanupTimer) return;
  const every = Math.max(60_000, Number(process.env.MEDIA_CLEANUP_MS) || 60 * 60 * 1000);
  const run = () => { runMediaCleanup().catch(e => console.error("[media] clean-up failed:", (e as Error)?.message)); };
  g._mediaCleanupTimer = setInterval(run, every);
  setTimeout(run, 30_000);   // once shortly after start, too
}
