import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { runMigrations } from "@/lib/migrate";
import { deleteMedia, mediaInfo, storageUsage, type MediaRow } from "@/lib/media";
import { MEDIA_LIMITS } from "@/config/school.config";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const albumOf = async (id: number) => (await pool.query(`SELECT * FROM gallery_albums WHERE id=$1`, [id])).rows[0] as any;

// GET: the album with its photos and videos (newest first), each with the day it will be removed (never in the
// Permanent Album). Everyone logged in. PATCH { name }: rename. DELETE: the album and everything in it. Office only;
// the Permanent Album can be renamed but never deleted.
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await requireSession(req);
  if (!auth.ok) return auth.response;
  await runMigrations();
  const a = await albumOf(Number((await params).id));
  if (!a) return NextResponse.json({ error: "Album not found." }, { status: 404 });
  const items = (await pool.query(`SELECT * FROM media_files WHERE album_id=$1 ORDER BY id DESC`, [a.id])).rows as MediaRow[];
  const permanent = !!Number(a.is_permanent);
  const removeOn = (created: string) => new Date(Date.parse(created) + MEDIA_LIMITS.galleryKeepDays * 86400000).toISOString().slice(0, 10);
  return NextResponse.json({
    album: { id: Number(a.id), name: a.name, permanent, createdAt: a.created_at },
    items: items.map(m => ({ ...mediaInfo(m)!, removeOn: permanent ? null : removeOn(m.created_at) })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireSession(req, ["superadmin", "accountant"]);
  if (!auth.ok) return auth.response;
  await runMigrations();
  const a = await albumOf(Number((await params).id));
  if (!a) return NextResponse.json({ error: "Album not found." }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const name = String(b.name ?? "").trim().slice(0, 80);
  if (!name) return NextResponse.json({ error: "Album name is required." }, { status: 400 });
  if ((await pool.query(`SELECT 1 FROM gallery_albums WHERE LOWER(name) = LOWER($1) AND id <> $2`, [name, a.id])).rows.length) return NextResponse.json({ error: "An album with this name already exists." }, { status: 409 });
  await pool.query(`UPDATE gallery_albums SET name=$1 WHERE id=$2`, [name, a.id]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await requireSession(req, ["superadmin", "accountant"]);
  if (!auth.ok) return auth.response;
  await runMigrations();
  const a = await albumOf(Number((await params).id));
  if (!a) return NextResponse.json({ error: "Album not found." }, { status: 404 });
  if (Number(a.is_permanent)) return NextResponse.json({ error: "The Permanent Album cannot be deleted." }, { status: 400 });
  let freed = 0;
  for (const m of (await pool.query(`SELECT id FROM media_files WHERE album_id=$1`, [a.id])).rows as any[]) freed += await deleteMedia(Number(m.id));
  await pool.query(`DELETE FROM gallery_albums WHERE id=$1`, [a.id]);
  return NextResponse.json({ ok: true, freed, usage: await storageUsage() });
}
