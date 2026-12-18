// MED: photos, videos and voice notes for homework, events and the gallery: limits (type, size, length, 3 GB / 500 MB),
// playing with byte ranges, download, who may see / upload / delete, and the automatic clean-up.
// The test files are made in memory: an MP4 / M4A header (ftyp + moov/mvhd with the wanted length) plus padding.
import { describe, it, expect, afterAll } from "vitest";
import fs from "node:fs";
import { get, post, put, del, withCookie } from "../helpers/api";
import { BASE } from "../helpers/env";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, count, db } from "../helpers/db";
import { mint, cookieHeader, superAdminToken, teacherSession, parentSession, accountantSession } from "../helpers/session";
import { schoolDate } from "../../src/lib/salary";

// covers: POST /api/media/upload
// covers: GET /api/media/[id]
// covers: DELETE /api/media/[id]
// covers: GET /api/media/usage
// covers: GET /api/mobile/media/[id]
// covers: GET /api/gallery/albums
// covers: POST /api/gallery/albums
// covers: GET /api/gallery/albums/[id]
// covers: PATCH /api/gallery/albums/[id]
// covers: DELETE /api/gallery/albums/[id]
// covers: GET /api/mobile/gallery/albums
// covers: GET /api/mobile/gallery/albums/[id]

const MB = 1024 * 1024;
const box = (type: string, body: Buffer) => { const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length, 0); h.write(type, 4, "latin1"); return Buffer.concat([h, body]); };
/** An MP4 (or M4A with brand "M4A ") of `seconds` length and about `bytes` big. */
function mp4(seconds: number, bytes = 4096, brand = "isom") {
  const ftyp = box("ftyp", Buffer.concat([Buffer.from(brand, "latin1"), Buffer.alloc(4), Buffer.from("isommp41", "latin1")]));
  const mvhdBody = Buffer.alloc(100);
  mvhdBody.writeUInt32BE(1000, 12);                 // timescale
  mvhdBody.writeUInt32BE(Math.round(seconds * 1000), 16);   // duration
  const moov = box("moov", box("mvhd", mvhdBody));
  const head = Buffer.concat([ftyp, moov]);
  const pad = Math.max(0, bytes - head.length - 8);
  return Buffer.concat([head, box("mdat", Buffer.alloc(pad, 7))]);
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 1)]);

async function upload(q: Record<string, string | number>, body: Buffer, cookie?: string) {
  const qs = new URLSearchParams(Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v)])));
  const res = await fetch(`${BASE}/api/media/upload?${qs}`, { method: "POST", body: new Uint8Array(body), headers: { "content-type": "application/octet-stream", cookie: cookie ?? cookieHeader(await superAdminToken()) } });
  const text = await res.text();
  let json: any = {}; try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, text };
}
const as = async (s: Parameters<typeof mint>[0]) => cookieHeader(await mint(s));
const made: number[] = [];
const albums: number[] = [];
afterAll(async () => {
  for (const id of made) await del(`/api/media/${id}`);
  for (const id of albums) await del(`/api/gallery/albums/${id}`);
  cleanupTestData();
});

describe("API-MED limits", () => {
  it("API-MED-1 a 9-minute video is taken; 11 minutes, over 60 MB or not a real video is refused", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const me = await as(teacherSession(t));
    const ok = await upload({ owner: "homework", kind: "video", name: "lesson.mp4" }, mp4(9 * 60), me);
    expect(ok.status, ok.text).toBe(200);
    made.push(ok.json.media.id);
    expect(ok.json.media).toMatchObject({ kind: "video", mime: "video/mp4", name: "lesson.mp4" });
    expect(ok.json.media.seconds).toBeCloseTo(540, 0);
    // a real-size video (5 MB) goes through every layer (the request filter used to stop anything above 2 MB)
    const real = await upload({ owner: "homework", kind: "video", name: "class.mp4" }, mp4(5 * 60, 5 * MB), me);
    expect(real.status, real.text).toBe(200);
    made.push(real.json.media.id);
    const long = await upload({ owner: "homework", kind: "video" }, mp4(11 * 60), me);
    expect(long.status).toBe(413);
    expect(long.json.error).toMatch(/at most 10 minutes/);
    const big = await upload({ owner: "homework", kind: "video" }, mp4(60, 61 * MB), me);
    expect(big.status).toBe(413);
    expect(big.json.error).toMatch(/60\.0 MB/);
    const fake = await upload({ owner: "homework", kind: "video", name: "fake.mp4" }, Buffer.from("this is not a video at all, just text".repeat(20)), me);
    expect(fake.status).toBe(415);
  });

  it("API-MED-2 a voice note: 4 minutes is taken; 6 minutes or over 10 MB is refused", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const me = await as(teacherSession(t));
    const ok = await upload({ owner: "homework", kind: "audio", name: "note.m4a" }, mp4(240, 4096, "M4A "), me);
    expect(ok.status, ok.text).toBe(200);
    made.push(ok.json.media.id);
    expect(ok.json.media).toMatchObject({ kind: "audio", mime: "audio/mp4" });
    expect((await upload({ owner: "homework", kind: "audio" }, mp4(360, 4096, "M4A "), me)).status).toBe(413);
    expect((await upload({ owner: "homework", kind: "audio" }, mp4(60, 11 * MB, "M4A "), me)).status).toBe(413);
  });

  it("API-MED-3 who may upload: a teacher for homework, not events or the gallery; a parent nothing", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const me = await as(teacherSession(t));
    expect((await upload({ owner: "event", kind: "video" }, mp4(30), me)).status).toBe(403);
    const permanent = one("SELECT id FROM gallery_albums WHERE is_permanent = 1").id;
    expect((await upload({ owner: "gallery", kind: "photo", albumId: permanent }, PNG, me)).status).toBe(403);
    expect((await upload({ owner: "homework", kind: "video" }, mp4(30), await as(parentSession("9000000000")))).status).toBe(403);
    expect((await upload({ owner: "homework", kind: "photo" }, PNG, me)).status).toBe(400);   // homework photos use their own route
  });
});

describe("API-MED homework video and voice note", () => {
  it("API-MED-4 saved with the homework; the parent of that class plays it (byte ranges) and downloads it; others may not", async () => {
    const t = await makeTeacher({ classes: ["2"] });
    const tc = await as(teacherSession(t));
    const kid = await makeStudent({ class: "2", section: "A" });
    const other = await makeStudent({ class: "3", section: "A" });
    const v = (await upload({ owner: "homework", kind: "video", name: "maths.mp4" }, mp4(90, 20000), tc)).json.media;
    const a = (await upload({ owner: "homework", kind: "audio", name: "note.m4a" }, mp4(30, 3000, "M4A "), tc)).json.media;
    const date = schoolDate();
    const subject = uniq("Sub");
    const save = await post("/api/teacher/homework", { date, classId: "2", section: "A", subject, content: "page 10", videoId: v.id, audioId: a.id }, { cookie: tc });
    expect(save.status, save.text).toBe(200);
    expect(one("SELECT video_id, audio_id FROM homework WHERE id = ?", save.json.id)).toEqual({ video_id: v.id, audio_id: a.id });

    const pc = await as(parentSession(kid.fatherPhone));
    const hw = (await get(`/api/parent/homework?studentId=${kid.id}&date=${date}`, { cookie: pc })).json.homework.find((h: any) => h.subject === subject);
    expect(hw.video).toMatchObject({ id: v.id, kind: "video" });
    expect(hw.audio).toMatchObject({ id: a.id, kind: "audio" });
    // plays in parts (a video player asks for byte ranges)
    const part = await fetch(`${BASE}/api/media/${v.id}`, { headers: { cookie: pc, range: "bytes=0-99" } });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toMatch(/^bytes 0-99\/\d+$/);
    expect((await part.arrayBuffer()).byteLength).toBe(100);
    const dl = await fetch(`${BASE}/api/media/${v.id}?download=1`, { headers: { cookie: pc } });
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-disposition")).toMatch(/attachment; filename="maths\.mp4"/);
    // a parent of another class may not
    expect((await fetch(`${BASE}/api/media/${v.id}`, { headers: { cookie: await as(parentSession(other.fatherPhone)) } })).status).toBe(403);
  });

  it("API-MED-11 each subject keeps its own voice note: a second subject's note does not replace the first; the parent (web and app) plays both", async () => {
    const t = await makeTeacher({ classes: ["2"] });
    const tc = await as(teacherSession(t));
    const kid = await makeStudent({ class: "2", section: "B" });
    const date = schoolDate();
    const [s1, s2] = [uniq("Kan"), uniq("Eng")];
    const a1 = (await upload({ owner: "homework", kind: "audio", name: "kannada.m4a" }, mp4(20, 3000, "M4A "), tc)).json.media;
    const save1 = await post("/api/teacher/homework", { date, classId: "2", section: "B", subject: s1, content: "read lesson", audioId: a1.id }, { cookie: tc });
    expect(save1.status, save1.text).toBe(200);
    const a2 = (await upload({ owner: "homework", kind: "audio", name: "english.m4a" }, mp4(25, 3000, "M4A "), tc)).json.media;
    const save2 = await post("/api/teacher/homework", { date, classId: "2", section: "B", subject: s2, content: "write words", audioId: a2.id }, { cookie: tc });
    expect(save2.status, save2.text).toBe(200);
    expect(a2.id).not.toBe(a1.id);
    expect(one("SELECT audio_id FROM homework WHERE id = ?", save1.json.id).audio_id).toBe(a1.id);   // untouched
    expect(one("SELECT audio_id FROM homework WHERE id = ?", save2.json.id).audio_id).toBe(a2.id);
    expect(count("media_files", "id IN (?, ?)", a1.id, a2.id)).toBe(2);
    // the first subject's note cannot be re-used for the second one either
    const reuse = await post("/api/teacher/homework", { date, classId: "2", section: "B", subject: s2, content: "write words", audioId: a1.id }, { cookie: tc });
    expect(reuse.status).toBe(400);
    expect(one("SELECT audio_id FROM homework WHERE id = ?", save1.json.id).audio_id).toBe(a1.id);

    // the parent website
    const pc = await as(parentSession(kid.fatherPhone));
    const list = (await get(`/api/parent/homework?studentId=${kid.id}&date=${date}`, { cookie: pc })).json.homework;
    expect(list.find((h: any) => h.subject === s1).audio).toMatchObject({ id: a1.id, kind: "audio", name: "kannada.m4a" });
    expect(list.find((h: any) => h.subject === s2).audio).toMatchObject({ id: a2.id, kind: "audio", name: "english.m4a" });
    for (const id of [a1.id, a2.id]) expect((await fetch(`${BASE}/api/media/${id}`, { headers: { cookie: pc } })).status).toBe(200);
    // the parent app (its own login and links)
    const gen = await post(`/api/super-admin/students/${kid.id}/password`);
    const login = await post("/api/mobile/login", { username: kid.fatherPhone, password: gen.json.password });
    expect(login.status, login.text).toBe(200);
    const bearer = { authorization: `Bearer ${login.json.token}` };
    const app = (await get(`/api/mobile/children/${kid.id}/homework?date=${date}`, bearer)).json;
    for (const [s, a] of [[s1, a1], [s2, a2]] as const) {
      const h = app.homework.find((x: any) => x.subject === s);
      expect(h.audio).toMatchObject({ id: a.id, kind: "audio", url: `/api/mobile/media/${a.id}` });
      expect((await fetch(`${BASE}${h.audio.url}`, { headers: bearer })).status).toBe(200);
    }
  });

  it("API-MED-5 delete: the teacher who uploaded it may; another teacher and a parent may not; the super admin may", async () => {
    const t1 = await makeTeacher({ classes: ["1"] }), t2 = await makeTeacher({ classes: ["1"] });
    const v = (await upload({ owner: "homework", kind: "video" }, mp4(20), await as(teacherSession(t1)))).json.media;
    const w = (await upload({ owner: "homework", kind: "video" }, mp4(20), await as(teacherSession(t1)))).json.media;
    expect((await del(`/api/media/${v.id}`, undefined, { cookie: await as(teacherSession(t2)) })).status).toBe(403);
    expect((await del(`/api/media/${v.id}`, undefined, { cookie: await as(parentSession("9000000000")) })).status).toBe(403);
    const file = one("SELECT file_name FROM media_files WHERE id = ?", v.id).file_name;
    const r = await del(`/api/media/${v.id}`, undefined, { cookie: await as(teacherSession(t1)) });
    expect(r.status, r.text).toBe(200);
    expect(r.json.freed).toBeGreaterThan(0);
    expect(count("media_files", "id = ?", v.id)).toBe(0);
    expect(fs.existsSync(`${process.env.MEDIA_DIR || "data/media"}/${file}`)).toBe(false);
    expect((await del(`/api/media/${w.id}`)).status).toBe(200);          // the super admin
  });
});

describe("API-MED event video", () => {
  it("API-MED-6 the super admin adds one to an event; a parent sees it with the event; a Teachers/Staff-only event's video stays hidden from parents", async () => {
    const v = (await upload({ owner: "event", kind: "video", name: "dance.mp4" }, mp4(120))).json.media;
    const ev = await post("/api/super-admin/events", { title: uniq("EvVid"), eventDate: "2099-01-05", eventType: "Other", audienceType: "all", videoId: v.id });
    expect(ev.status, ev.text).toBe(200);
    const kid = await makeStudent({ class: "1", section: "A" });
    const pc = await as(parentSession(kid.fatherPhone));
    const listed = (await get("/api/super-admin/events", { cookie: pc })).json.events.find((e: any) => e.id === ev.json.id);
    expect(listed.video).toMatchObject({ id: v.id });
    expect((await fetch(`${BASE}/api/media/${v.id}`, { headers: { cookie: pc, range: "bytes=0-9" } })).status).toBe(206);

    const s = (await upload({ owner: "event", kind: "video" }, mp4(30))).json.media;
    const staffEv = await post("/api/super-admin/events", { title: uniq("EvStaffVid"), eventDate: "2099-01-06", eventType: "Other", audienceType: "staff", videoId: s.id });
    expect((await fetch(`${BASE}/api/media/${s.id}`, { headers: { cookie: pc } })).status).toBe(403);
    // the accountant may not delete an event video
    expect((await del(`/api/media/${v.id}`, undefined, { cookie: await as(accountantSession(1)) })).status).toBe(403);
    for (const id of [ev.json.id, staffEv.json.id]) await del(`/api/super-admin/events/${id}`);
    expect(count("media_files", "id IN (?, ?)", v.id, s.id)).toBe(0);    // an event's video goes with the event
  });
});

describe("API-MED gallery", () => {
  it("API-MED-7 the office makes an album and uploads; everyone sees it; teachers and parents cannot upload or delete; the Permanent Album cannot be deleted", async () => {
    const name = uniq("Album");
    const a = await post("/api/gallery/albums", { name });
    expect(a.status, a.text).toBe(200);
    albums.push(a.json.id);
    expect((await post("/api/gallery/albums", { name })).status).toBe(409);
    const acc = await as(accountantSession(1));
    const photo = await upload({ owner: "gallery", kind: "photo", albumId: a.json.id, name: "team.png" }, PNG, acc);
    expect(photo.status, photo.text).toBe(200);
    const video = await upload({ owner: "gallery", kind: "video", albumId: a.json.id, name: "race.mp4" }, mp4(60));
    expect(video.status, video.text).toBe(200);
    const t = await makeTeacher({ classes: ["1"] });
    const tc = await as(teacherSession(t));
    const album = (await get(`/api/gallery/albums/${a.json.id}`, { cookie: tc })).json;
    expect(album.items.map((i: any) => i.name).sort()).toEqual(["race.mp4", "team.png"]);
    expect(album.items[0].removeOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await post("/api/gallery/albums", { name: "x" }, { cookie: tc })).status).toBe(403);
    expect((await del(`/api/media/${photo.json.media.id}`, undefined, { cookie: tc })).status).toBe(403);
    expect((await put(`/api/gallery/albums/${a.json.id}`, {}, { cookie: tc })).status).toBeGreaterThanOrEqual(400);
    // the accountant may delete gallery items and rename albums
    expect((await del(`/api/media/${photo.json.media.id}`, undefined, { cookie: acc })).status).toBe(200);
    expect((await (await import("../helpers/api")).patch(`/api/gallery/albums/${a.json.id}`, { name: name + " 2" }, { cookie: acc })).status).toBe(200);
    const permanent = one("SELECT id FROM gallery_albums WHERE is_permanent = 1").id;
    expect((await del(`/api/gallery/albums/${permanent}`)).status).toBe(400);
    // deleting the album removes what is in it
    expect((await del(`/api/gallery/albums/${a.json.id}`)).status).toBe(200);
    expect(count("media_files", "album_id = ?", a.json.id)).toBe(0);
  });

  it("API-MED-8 the storage use is reported, and full storage refuses uploads (limits lowered for the test through the database)", async () => {
    const u = await get("/api/media/usage");
    expect(u.status).toBe(200);
    expect(u.json.limit).toBe(3 * 1024 * MB);
    expect(u.json.permanentLimit).toBe(500 * MB);
    expect((await get("/api/media/usage", { cookie: await as(teacherSession(await makeTeacher())) })).status).toBe(403);
    // fill the Permanent Album with a fake 500 MB record: the next upload to it is refused
    const permanent = one("SELECT id FROM gallery_albums WHERE is_permanent = 1").id;
    const filler = db().prepare(`INSERT INTO media_files (file_name, kind, mime, size_bytes, owner, album_id, uploaded_by, created_at) VALUES (?, 'photo', 'image/png', ?, 'gallery', ?, 'test', ?)`)
      .run(`zz-filler-${Date.now()}.png`, 500 * MB, permanent, new Date().toISOString()).lastInsertRowid;
    try {
      const r = await upload({ owner: "gallery", kind: "photo", albumId: permanent }, PNG);
      expect(r.status).toBe(507);
      expect(r.json.error).toMatch(/Permanent Album is full/);
    } finally {
      db().prepare(`DELETE FROM media_files WHERE id = ?`).run(filler);
    }
  });

  it("API-MED-9 the parent app sees the gallery through its own login", async () => {
    const kid = await makeStudent({ class: "1", section: "A" });
    const gen = await post(`/api/super-admin/students/${kid.id}/password`);
    const login = await post("/api/mobile/login", { username: kid.fatherPhone, password: gen.json.password });
    const bearer = { authorization: `Bearer ${login.json.token}` };
    const list = await get("/api/mobile/gallery/albums", bearer);
    expect(list.status, list.text).toBe(200);
    const perm = list.json.albums.find((a: any) => a.permanent);
    expect(perm).toBeTruthy();
    const v = (await upload({ owner: "gallery", kind: "video", albumId: perm.id, name: "zz.mp4" }, mp4(10))).json.media;
    made.push(v.id);
    const album = (await get(`/api/mobile/gallery/albums/${perm.id}`, bearer)).json;
    const item = album.items.find((i: any) => i.id === v.id);
    expect(item.url).toBe(`/api/mobile/media/${v.id}`);
    expect((await fetch(`${BASE}${item.url}`, { headers: { ...bearer, range: "bytes=0-3" } })).status).toBe(206);
  });
});

describe("API-MED clean-up", () => {
  it("API-MED-10 homework media after 7 days, an event video 7 days after Completed, gallery items after 30 days; never the Permanent Album", async () => {
    const { runMediaCleanup } = await import("../../src/lib/mediaCleanup");
    const t = await makeTeacher({ classes: ["1"] });
    const tc = await as(teacherSession(t));
    const old = (await upload({ owner: "homework", kind: "video" }, mp4(10), tc)).json.media;
    const subject = uniq("Old");
    const hw = await post("/api/teacher/homework", { date: schoolDate(), classId: "1", section: "A", subject, content: "x", videoId: old.id }, { cookie: tc });
    expect(hw.status, hw.text).toBe(200);
    db().prepare(`UPDATE homework SET date = '2001-01-01' WHERE id = ?`).run(hw.json.id);     // 7+ days ago

    const ev = (await upload({ owner: "event", kind: "video" }, mp4(10))).json.media;
    const e = await post("/api/super-admin/events", { title: uniq("EvOld"), eventDate: "2001-01-01", eventType: "Other", isCompleted: true, videoId: ev.id });
    db().prepare(`UPDATE school_events SET completed_at = '2001-01-02T00:00:00.000Z' WHERE id = ?`).run(e.json.id);

    const al = await post("/api/gallery/albums", { name: uniq("OldAlbum") });
    albums.push(al.json.id);
    const g = (await upload({ owner: "gallery", kind: "photo", albumId: al.json.id }, PNG)).json.media;
    db().prepare(`UPDATE media_files SET created_at = '2001-01-01T00:00:00.000Z' WHERE id = ?`).run(g.id);
    const permanent = one("SELECT id FROM gallery_albums WHERE is_permanent = 1").id;
    const keep = (await upload({ owner: "gallery", kind: "photo", albumId: permanent }, PNG)).json.media;
    made.push(keep.id);
    db().prepare(`UPDATE media_files SET created_at = '2001-01-01T00:00:00.000Z' WHERE id = ?`).run(keep.id);

    const r = await runMediaCleanup();
    expect(r.files).toBeGreaterThanOrEqual(3);
    expect(count("media_files", "id IN (?, ?, ?)", old.id, ev.id, g.id)).toBe(0);
    expect(one("SELECT video_id, content FROM homework WHERE id = ?", hw.json.id)).toEqual({ video_id: null, content: "x" });   // the text stays
    expect(one("SELECT video_id FROM school_events WHERE id = ?", e.json.id)).toEqual({ video_id: null });
    expect(count("media_files", "id = ?", keep.id)).toBe(1);                // the Permanent Album is never cleaned
    await del(`/api/super-admin/events/${e.json.id}`);
  });
});
