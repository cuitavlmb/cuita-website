import { NextRequest, NextResponse } from "next/server";
import { body, err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { pointOf } from "@/lib/karnataka";
import { feed, getPostRow, newExpiry, perKg, postFields, setMedia, shapeRows } from "@/lib/posts";
import { num, str } from "@/lib/validate";

// Buyer feed: every farmer's active posts, nearest first. Farmers never see other farmers' posts (403).
export async function GET(req: NextRequest) {
  const a = requireUser(req, "buyer");
  if (!a.ok) return a.response;
  const sp = req.nextUrl.searchParams;
  const from = pointOf(sp.get("lat"), sp.get("lng"), null) ?? pointOf(a.value.lat, a.value.lng, a.value.district);
  const marketId = num(sp.get("market")), itemId = num(sp.get("item"));
  const offset = num(sp.get("offset")) ?? 0;
  // Remember what buyers look for, so farmers can see "what buyers want near you" (first page only).
  if ((itemId || marketId) && offset === 0) {
    getDb().prepare(`INSERT INTO searches (user_id,item_id,market_id,district) VALUES (?,?,?,?)`).run(a.value.id, itemId, marketId, a.value.district);
  }
  const sort = sp.get("sort");
  const r = feed(a.value, {
    marketId, itemId, maxKm: num(sp.get("maxKm")), minPrice: num(sp.get("minPrice")), maxPrice: num(sp.get("maxPrice")),
    q: str(sp.get("q"), 40), organic: sp.get("organic") === "1",
    sort: sort === "new" || sort === "cheap" ? sort : "near", offset, limit: num(sp.get("limit")) ?? 20, from,
  });
  return NextResponse.json(r);
}

// Farmer adds a post. Photos/video are uploaded first (/api/uploads) and their ids sent as mediaIds.
export async function POST(req: NextRequest) {
  const a = requireUser(req, "farmer");
  if (!a.ok) return a.response;
  if (!a.value.phone) return err(400, "Please add your mobile number in Profile first.", "needs_phone");
  const b = await body(req);
  const f = postFields(b, a.value, true);
  if ("error" in f) return err(400, f.error, f.field);
  const c = f.cols;
  const db = getDb();
  const id = db.transaction(() => {
    const info = db.prepare(`INSERT INTO posts (farmer_id,item_id,quantity,unit,price,price_per_kg,description,available_from,organic,village,taluk,district,lat,lng,expires_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(a.value.id, c.item_id, c.quantity, c.unit, c.price, perKg(c.price as number, c.unit as string),
      c.description, c.available_from, c.organic, c.village, c.taluk, c.district, c.lat, c.lng, newExpiry());
    const pid = Number(info.lastInsertRowid);
    setMedia(pid, f.media!);
    return pid;
  })();
  return NextResponse.json({ post: shapeRows([getPostRow(id)])[0] }, { status: 201 });
}
