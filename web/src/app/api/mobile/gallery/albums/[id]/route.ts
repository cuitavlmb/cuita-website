import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";
import { runMigrations } from "@/lib/migrate";
import { mediaInfo, type MediaRow } from "@/lib/media";

export const dynamic = "force-dynamic";

// One album for the parent app: its photos and videos (newest first), each played / downloaded through /api/mobile/media.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    await runMigrations();
    const a = (await pool.query(`SELECT * FROM gallery_albums WHERE id=$1`, [Number((await params).id)])).rows[0] as any;
    if (!a) return NextResponse.json({ error: "Album not found." }, { status: 404 });
    const items = (await pool.query(`SELECT * FROM media_files WHERE album_id=$1 ORDER BY id DESC`, [a.id])).rows as MediaRow[];
    return NextResponse.json({
      album: { id: Number(a.id), name: a.name, permanent: !!Number(a.is_permanent) },
      items: items.map(m => { const i = mediaInfo(m)!; return { ...i, url: `/api/mobile/media/${i.id}`, downloadUrl: `/api/mobile/media/${i.id}?download=1` }; }),
    });
  } catch (e: any) {
    return serverError(e);
  }
}
