import { notifyStudents, notifyAllParents, notifyClass } from "@/lib/notify";
import { schoolDate } from "@/config/school.config";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { requireSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { getTeacherAssignedClasses, getTeacherName } from "@/lib/teacherScope";
import { claimMedia, deleteMedia, getMedia, mediaInfoById, canDeleteMedia } from "@/lib/media";
import fsp from "node:fs/promises";
import path from "node:path";

/** Removes an old homework picture file (hw-*.jpg / .png in public/images/uploads) that is no longer used. */
async function dropHomeworkPhoto(url: string | null | undefined) {
  const name = path.basename(String(url ?? ""));
  if (!/^hw-[A-Za-z0-9._-]+$/.test(name)) return;
  if ((await pool.query(`SELECT 1 FROM homework WHERE image = $1`, [url])).rows.length) return;   // still used by another homework
  await fsp.rm(path.join(process.cwd(), "public", "images", "uploads", name), { force: true });
}

const MAX_CONTENT = 10000;

// Lists the homework already posted for a given class+section+date, so the teacher
// can see what's assigned and edit it. Scoped to the teacher's assigned classes.
export async function GET(req: NextRequest) {
  await runMigrations();
  try {
    const { searchParams } = new URL(req.url);
    const classId = searchParams.get("class");
    const section = searchParams.get("section");
    const date = searchParams.get("date");
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const teacherId = String(auth.session.teacherDbId);

    if (!classId || !section || !date) return NextResponse.json({ homework: [] });

    const assigned = await getTeacherAssignedClasses(teacherId);
    if (!assigned.includes(classId)) {
      return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
    }

    const rows = await pool.query(
      `SELECT id, subject, content, image, video_id, audio_id, assigned_by, updated_at FROM homework
       WHERE date=$1 AND class_id=$2 AND section=$3 ORDER BY subject`,
      [date, classId, section]
    );
    const homework = [];
    for (const r of rows.rows as any[]) homework.push({ ...r, video: await mediaInfoById(r.video_id), audio: await mediaInfoById(r.audio_id) });
    return NextResponse.json({ homework });
  } catch (e: any) {
    return NextResponse.json({ homework: [], error: safeMessage(e) }, { status: 500 });
  }
}

// Upserts one subject's homework for a class+section+date (one row per
// date+class+section+subject). Mirrors the attendance POST upsert pattern.
export async function POST(req: NextRequest) {
  await runMigrations();
  try {
    const b = await req.json();
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const teacherId = String(auth.session.teacherDbId);
    const date = b.date;
    const classId = b.classId;
    const section = b.section;
    const subject = (b.subject || "").trim();
    const content = (b.content || "").trim();

    if (!date || !classId || !section || !subject) {
      return NextResponse.json({ error: "date, class, section and subject are required." }, { status: 400 });
    }
    if (!content) return NextResponse.json({ error: "Homework content is required." }, { status: 400 });
    if (String(date) < schoolDate()) {
      return NextResponse.json({ error: "Homework can only be given for today or a later day." }, { status: 400 });
    }
    const image = typeof b.image === "string" && /^\/api\/content\/uploads\/[A-Za-z0-9._-]+$/.test(b.image) ? b.image : null;
    if (content.length > MAX_CONTENT) {
      return NextResponse.json({ error: `Homework must be ${MAX_CONTENT} characters or fewer.` }, { status: 400 });
    }

    const assigned = await getTeacherAssignedClasses(teacherId);
    if (!assigned.includes(classId)) {
      return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
    }
    const assignedBy = await getTeacherName(teacherId);
    const now = new Date().toISOString();

    const existing = await pool.query(
      `SELECT id, image, video_id, audio_id FROM homework WHERE date=$1 AND class_id=$2 AND section=$3 AND subject=$4`,
      [date, classId, section, subject]
    );
    // the video and the voice note: { videoId, audioId } from /api/media/upload; null removes it; left out keeps it
    const attach = async (homeworkId: number, key: "videoId" | "audioId", kind: "video" | "audio", old: number | null) => {
      if (!(key in b)) return old;
      const next = b[key] == null || b[key] === "" ? null : await claimMedia(b[key], "homework", kind, homeworkId);
      if (b[key] != null && b[key] !== "" && next == null) throw Object.assign(new Error(`That ${kind === "video" ? "video" : "voice note"} could not be attached. Upload it again.`), { status: 400 });
      if (old && old !== next) {
        const m = await getMedia(old);
        if (m && canDeleteMedia(m, auth.session)) await deleteMedia(old);
        else if (m) return old;   // someone else's file: only its uploader (or the super admin) may remove it
      }
      return next;
    };
    if (existing.rows.length > 0) {
      const row = existing.rows[0] as any;
      const id = Number(row.id);
      const videoId = await attach(id, "videoId", "video", row.video_id ? Number(row.video_id) : null);
      const audioId = await attach(id, "audioId", "audio", row.audio_id ? Number(row.audio_id) : null);
      await pool.query(
        `UPDATE homework SET content=$1, assigned_by=$2, updated_at=$3, image=$5, video_id=$6, audio_id=$7 WHERE id=$4`,
        [content, assignedBy, now, id, image, videoId, audioId]
      );
      if (row.image && row.image !== image) await dropHomeworkPhoto(row.image);
      await notifyClass(classId, section, { type: "homework", title: "New homework", body: `Homework for ${subject} (${date}) was updated.`, key: `hw-${classId}-${section}-${date}-${subject}` });
      return NextResponse.json({ id });
    }
    const r = await pool.query(
      `INSERT INTO homework (date, class_id, section, subject, content, assigned_by, created_at, updated_at, image)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$8) RETURNING id`,
      [date, classId, section, subject, content, assignedBy, now, image]
    );
    const newId = Number(r.rows[0].id);
    const videoId = await attach(newId, "videoId", "video", null);
    const audioId = await attach(newId, "audioId", "audio", null);
    if (videoId || audioId) await pool.query(`UPDATE homework SET video_id=$1, audio_id=$2 WHERE id=$3`, [videoId, audioId, newId]);
    await notifyClass(classId, section, { type: "homework", title: "New homework", body: `Homework for ${subject} (${date}) was added.`, key: `hw-${classId}-${section}-${date}-${subject}` });
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    if (e?.status === 400) return NextResponse.json({ error: e.message }, { status: 400 });
    return dbError(e);
  }
}

// Clears one subject's homework for a class+section+date.
export async function DELETE(req: NextRequest) {
  await runMigrations();
  try {
    const { searchParams } = new URL(req.url);
    const classId = searchParams.get("class");
    const section = searchParams.get("section");
    const date = searchParams.get("date");
    const subject = searchParams.get("subject");
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const teacherId = String(auth.session.teacherDbId);

    if (!classId || !section || !date || !subject) {
      return NextResponse.json({ error: "date, class, section and subject are required." }, { status: 400 });
    }

    const assigned = await getTeacherAssignedClasses(teacherId);
    if (!assigned.includes(classId)) {
      return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
    }

    const gone = (await pool.query(`SELECT image, video_id, audio_id FROM homework WHERE date=$1 AND class_id=$2 AND section=$3 AND subject=$4`, [date, classId, section, subject])).rows as any[];
    await pool.query(
      `DELETE FROM homework WHERE date=$1 AND class_id=$2 AND section=$3 AND subject=$4`,
      [date, classId, section, subject]
    );
    // its files go with it
    for (const g of gone) {
      for (const mid of [g.video_id, g.audio_id]) if (mid) await deleteMedia(Number(mid));
      if (g.image) await dropHomeworkPhoto(g.image);
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
