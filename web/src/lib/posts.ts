import { addDays, getDb, todayIST } from "./db";
import { KG_PER_UNIT, UNITS } from "./catalog";
import { imageUrl } from "./catalogQueries";
import { findDistrict, pointOf } from "./karnataka";
import { fileUrl, ownUploads } from "./media";
import type { User } from "./auth";
import { isDate, num, str, text } from "./validate";

export const POST_DAYS = 30;
export const MAX_PHOTOS = 6;

const POST_SELECT = `SELECT p.*, i.name_en item_en, i.name_kn item_kn, i.emoji item_emoji, i.image item_image, i.market_id,
  u.name farmer_name, u.village farmer_village, u.district farmer_district, u.verified farmer_verified, u.created_at farmer_since`;

export function mediaOf(postIds: number[]): Map<number, { id: number; kind: string; url: string }[]> {
  const m = new Map<number, { id: number; kind: string; url: string }[]>();
  if (!postIds.length) return m;
  const rows = getDb().prepare(`SELECT pm.post_id, u.id, u.kind, u.filename FROM post_media pm JOIN uploads u ON u.id=pm.upload_id
    WHERE pm.post_id IN (${postIds.map(() => "?").join(",")}) ORDER BY pm.post_id, pm.sort, pm.id`).all(...postIds) as any[];
  for (const r of rows) { if (!m.has(r.post_id)) m.set(r.post_id, []); m.get(r.post_id)!.push({ id: r.id, kind: r.kind, url: fileUrl(r.filename) }); }
  return m;
}

function shape(r: any, media: { id: number; kind: string; url: string }[]) {
  const d = findDistrict(r.district);
  return {
    id: r.id, itemId: r.item_id, marketId: r.market_id,
    item: { en: r.item_en, kn: r.item_kn, emoji: r.item_emoji, image: imageUrl(r.item_image) },
    quantity: r.quantity, unit: r.unit, price: r.price, pricePerKg: r.price_per_kg,
    description: r.description, availableFrom: r.available_from, organic: !!r.organic,
    village: r.village, taluk: r.taluk, district: r.district, districtEn: d?.en ?? null, districtKn: d?.kn ?? null,
    km: r.km == null ? null : Math.round(r.km * 10) / 10,
    status: r.status, views: r.views, calls: r.calls, expiresAt: r.expires_at, createdAt: r.created_at, updatedAt: r.updated_at,
    farmer: { id: r.farmer_id, name: r.farmer_name, village: r.farmer_village, district: r.farmer_district, verified: !!r.farmer_verified, since: r.farmer_since },
    photos: media.filter(x => x.kind === "image").map(x => x.url),
    video: media.find(x => x.kind === "video")?.url ?? null,
    voice: media.find(x => x.kind === "audio")?.url ?? null,      // farmer's voice description (any language)
    media,
  };
}
export type PostOut = ReturnType<typeof shape>;

export function shapeRows(rows: any[]): PostOut[] {
  const media = mediaOf(rows.map(r => r.id));
  return rows.map(r => shape(r, media.get(r.id) ?? []));
}

export function getPostRow(id: number, from?: { lat: number; lng: number } | null): any {
  return getDb().prepare(`${POST_SELECT}, dist_km(p.lat,p.lng,?,?) km FROM posts p JOIN items i ON i.id=p.item_id JOIN users u ON u.id=p.farmer_id WHERE p.id=?`)
    .get(from?.lat ?? null, from?.lng ?? null, id);
}

export interface FeedQuery { marketId?: number | null; itemId?: number | null; maxKm?: number | null; minPrice?: number | null; maxPrice?: number | null;
  q?: string | null; organic?: boolean; sort?: "near" | "new" | "cheap"; offset?: number; limit?: number; from: { lat: number; lng: number } | null }

/** Active posts for a buyer: no blocked farmers, nobody the buyer blocked (or who blocked the buyer). */
export function feed(buyer: User, f: FeedQuery): { posts: PostOut[]; hasMore: boolean } {
  const where = [`p.status='active'`, `p.expires_at > CURRENT_TIMESTAMP`, `u.blocked=0`,
    `NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id=? AND b.blocked_id=p.farmer_id) OR (b.user_id=p.farmer_id AND b.blocked_id=?))`];
  const args: unknown[] = [buyer.id, buyer.id];
  if (f.marketId) { where.push(`i.market_id=?`); args.push(f.marketId); }
  if (f.itemId) { where.push(`p.item_id=?`); args.push(f.itemId); }
  if (f.minPrice != null) { where.push(`p.price>=?`); args.push(f.minPrice); }
  if (f.maxPrice != null) { where.push(`p.price<=?`); args.push(f.maxPrice); }
  if (f.organic) where.push(`p.organic=1`);
  if (f.q) { where.push(`(lower(i.name_en) LIKE ? OR i.name_kn LIKE ? OR lower(p.description) LIKE ? OR lower(p.village) LIKE ?)`); const l = `%${f.q.toLowerCase()}%`; args.push(l, l, l, l); }
  const from = f.from;
  // The outer query works on the inner rows, so it names their columns without the "p." prefix.
  const maxKm = from && f.maxKm ? num(f.maxKm) : null;
  const order = f.sort === "new" ? `created_at DESC` : f.sort === "cheap" ? `COALESCE(price_per_kg, price) ASC` : from ? `km ASC, created_at DESC` : `created_at DESC`;
  const limit = Math.min(50, Math.max(1, f.limit ?? 20)), offset = Math.max(0, f.offset ?? 0);
  const rows = getDb().prepare(`SELECT * FROM (${POST_SELECT}, dist_km(p.lat,p.lng,?,?) km FROM posts p JOIN items i ON i.id=p.item_id JOIN users u ON u.id=p.farmer_id
    WHERE ${where.join(" AND ")}) WHERE (? IS NULL OR km <= ?) ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(from?.lat ?? null, from?.lng ?? null, ...args, maxKm, maxKm, limit + 1, offset) as any[];
  return { posts: shapeRows(rows.slice(0, limit)), hasMore: rows.length > limit };
}

export function myPosts(farmerId: number): PostOut[] {
  const rows = getDb().prepare(`${POST_SELECT}, NULL km,
      (SELECT COUNT(*) FROM chats c WHERE c.post_id=p.id) chats
    FROM posts p JOIN items i ON i.id=p.item_id JOIN users u ON u.id=p.farmer_id
    WHERE p.farmer_id=? AND p.status NOT IN ('deleted') ORDER BY CASE p.status WHEN 'active' THEN 0 ELSE 1 END, p.created_at DESC`).all(farmerId) as any[];
  const out = shapeRows(rows);
  return out.map((p, i) => ({ ...p, chats: rows[i].chats })) as any;
}

/** Validate post fields from the app. Returns the columns to write, or an error message. */
export function postFields(b: Record<string, any>, farmer: User, creating: boolean): { cols: Record<string, unknown>; media?: { id: number; kind: string }[] } | { error: string; field?: string } {
  const cols: Record<string, unknown> = {};
  const has = (k: string) => creating || k in b;
  if (has("itemId")) {
    const item = getDb().prepare(`SELECT id,default_unit FROM items WHERE id=? AND active=1`).get(Number(b.itemId)) as { id: number } | undefined;
    if (!item) return { error: "Please choose what you are selling.", field: "itemId" };
    cols.item_id = item.id;
  }
  if (has("quantity")) { const q = num(b.quantity); if (q == null || q <= 0 || q > 1e7) return { error: "Please enter the quantity.", field: "quantity" }; cols.quantity = q; }
  if (has("unit")) { if (!UNITS.includes(b.unit)) return { error: "Please choose a unit.", field: "unit" }; cols.unit = b.unit; }
  if (has("price")) { const p = num(b.price); if (p == null || p <= 0 || p > 1e8) return { error: "Please enter your price.", field: "price" }; cols.price = p; }
  if (has("description")) cols.description = text(b.description, 1500);
  if (has("availableFrom")) { const d = b.availableFrom; if (d && !isDate(d)) return { error: "Bad date.", field: "availableFrom" }; cols.available_from = d && d > todayIST() ? d : null; }
  if (has("organic")) cols.organic = b.organic ? 1 : 0;
  if (creating || "lat" in b || "village" in b || "district" in b) {
    const village = str(b.village, 80) ?? farmer.village, taluk = str(b.taluk, 80) ?? farmer.taluk;
    const district = findDistrict(b.district)?.key ?? farmer.district;
    const pt = pointOf(b.lat, b.lng, null) ?? pointOf(farmer.lat, farmer.lng, district);
    Object.assign(cols, { village, taluk, district, lat: pt?.lat ?? null, lng: pt?.lng ?? null });
  }
  let media: { id: number; kind: string }[] | undefined;
  if (creating || "mediaIds" in b) {
    media = ownUploads(farmer.id, b.mediaIds);
    const photos = media.filter(m => m.kind === "image"), videos = media.filter(m => m.kind === "video"), voices = media.filter(m => m.kind === "audio");
    if (photos.length < 1) return { error: "Please add at least one photo.", field: "media" };
    if (photos.length > MAX_PHOTOS) return { error: `At most ${MAX_PHOTOS} photos.`, field: "media" };
    if (videos.length > 1) return { error: "Only one video per post.", field: "media" };
    if (voices.length > 1) return { error: "Only one voice description per post.", field: "media" };
  }
  return { cols, media };
}

/** price_per_kg for comparing with mandi prices. */
export function perKg(price: number, unit: string): number | null {
  const k = KG_PER_UNIT[unit];
  return k ? Math.round((price / k) * 100) / 100 : null;
}

export function setMedia(postId: number, media: { id: number }[]) {
  const db = getDb();
  db.prepare(`DELETE FROM post_media WHERE post_id=?`).run(postId);
  const ins = db.prepare(`INSERT INTO post_media (post_id,upload_id,sort) VALUES (?,?,?)`);
  media.forEach((m, i) => ins.run(postId, m.id, i));
}

export const newExpiry = () => addDays(todayIST(), POST_DAYS) + " 23:59:59";
