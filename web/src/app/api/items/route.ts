import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ITEM_COLS, imageUrl } from "@/lib/catalogQueries";
import { getDb } from "@/lib/db";

// Search items by English or Kannada name (also used by voice search). Without q: every item.
export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 40).toLowerCase();
  const rows = q
    ? getDb().prepare(`SELECT ${ITEM_COLS} FROM items i WHERE i.active=1 AND (lower(i.name_en) LIKE ? OR i.name_kn LIKE ? OR i.key LIKE ?) ORDER BY i.id LIMIT 30`).all(`%${q}%`, `%${q}%`, `%${q}%`)
    : getDb().prepare(`SELECT ${ITEM_COLS} FROM items i WHERE i.active=1 ORDER BY i.market_id,i.id`).all();
  return NextResponse.json({ items: (rows as any[]).map(i => ({ ...i, image: imageUrl(i.image) })) });
}
