import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";
import { runMigrations } from "@/lib/migrate";

export const dynamic = "force-dynamic";

// The parent app's Gallery: the albums (Permanent Album first), each with its counts and a cover photo. View only.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    await runMigrations();
    const albums = (await pool.query(`
      SELECT a.id, a.name, a.is_permanent, a.created_at,
        SUM(CASE WHEN m.kind='photo' THEN 1 ELSE 0 END) AS photos, SUM(CASE WHEN m.kind='video' THEN 1 ELSE 0 END) AS videos,
        (SELECT id FROM media_files c WHERE c.album_id = a.id AND c.kind = 'photo' ORDER BY c.id DESC LIMIT 1) AS cover_id
      FROM gallery_albums a LEFT JOIN media_files m ON m.album_id = a.id
      GROUP BY a.id ORDER BY a.is_permanent DESC, a.created_at DESC, a.id DESC`)).rows as any[];
    return NextResponse.json({
      albums: albums.map(a => ({
        id: Number(a.id), name: a.name, permanent: !!Number(a.is_permanent), createdAt: a.created_at,
        photos: Number(a.photos) || 0, videos: Number(a.videos) || 0,
        coverUrl: a.cover_id ? `/api/mobile/media/${a.cover_id}` : null,
      })),
    });
  } catch (e: any) {
    return serverError(e);
  }
}
