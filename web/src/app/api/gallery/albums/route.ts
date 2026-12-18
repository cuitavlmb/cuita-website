import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { runMigrations } from "@/lib/migrate";
import { safeMessage } from "@/lib/dbErrors";
import { storageUsage, uploaderOf } from "@/lib/media";

export const dynamic = "force-dynamic";

// The gallery's albums. Everyone logged in sees them (parents and teachers view and download); only the office
// (super admin and accountant) creates them. The Permanent Album always comes first.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireSession(req);
    if (!auth.ok) return auth.response;
    await runMigrations();
    const albums = (await pool.query(`
      SELECT a.id, a.name, a.is_permanent, a.created_at,
        COUNT(m.id) AS items, COALESCE(SUM(m.size_bytes),0) AS bytes,
        SUM(CASE WHEN m.kind='photo' THEN 1 ELSE 0 END) AS photos, SUM(CASE WHEN m.kind='video' THEN 1 ELSE 0 END) AS videos,
        (SELECT id FROM media_files c WHERE c.album_id = a.id AND c.kind = 'photo' ORDER BY c.id DESC LIMIT 1) AS cover_id
      FROM gallery_albums a LEFT JOIN media_files m ON m.album_id = a.id
      GROUP BY a.id ORDER BY a.is_permanent DESC, a.created_at DESC, a.id DESC`)).rows as any[];
    const office = auth.session.role === "superadmin" || auth.session.role === "accountant";
    return NextResponse.json({
      albums: albums.map(a => ({
        id: Number(a.id), name: a.name, permanent: !!Number(a.is_permanent), createdAt: a.created_at,
        items: Number(a.items) || 0, photos: Number(a.photos) || 0, videos: Number(a.videos) || 0, bytes: Number(a.bytes) || 0,
        coverUrl: a.cover_id ? `/api/media/${a.cover_id}` : null, coverId: a.cover_id ? Number(a.cover_id) : null,
      })),
      ...(office ? { usage: await storageUsage() } : {}),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ albums: [], error: safeMessage(e) }, { status: 500 });
  }
}

// POST { name } -> a new album (office only)
export async function POST(req: NextRequest) {
  const auth = await requireSession(req, ["superadmin", "accountant"]);
  if (!auth.ok) return auth.response;
  await runMigrations();
  const b = await req.json().catch(() => ({}));
  const name = String(b.name ?? "").trim().slice(0, 80);
  if (!name) return NextResponse.json({ error: "Album name is required." }, { status: 400 });
  if ((await pool.query(`SELECT 1 FROM gallery_albums WHERE LOWER(name) = LOWER($1)`, [name])).rows.length) return NextResponse.json({ error: "An album with this name already exists." }, { status: 409 });
  const r = await pool.query(`INSERT INTO gallery_albums (name, is_permanent, created_by, created_at) VALUES ($1,0,$2,$3) RETURNING id`, [name, uploaderOf(auth.session), new Date().toISOString()]);
  return NextResponse.json({ id: Number(r.rows[0].id) });
}
