import { addDays, getDb, todayIST } from "./db";
import { KG_PER_UNIT } from "./catalog";
import { distanceKm, DISTRICTS, pointOf } from "./karnataka";
import { districtModalKg } from "./prices";
import type { User } from "./auth";

// "Analyze & plan". Buyers: what is on sale near them now and what will be ready soon, with asking vs mandi price.
// Farmers: what buyers near them are looking for, how much is on offer nearby (counts only, never other farmers' posts),
// and how their own posts are doing.

interface Agg { itemId: number; en: string; kn: string; emoji: string; posts: number; qtyKg: number; qtyOther: Record<string, number>; askKg: number[]; nearestKm: number | null; earliest: string | null }

function aggregate(rows: any[]): Agg[] {
  const m = new Map<number, Agg>();
  for (const r of rows) {
    let a = m.get(r.item_id);
    if (!a) m.set(r.item_id, (a = { itemId: r.item_id, en: r.name_en, kn: r.name_kn, emoji: r.emoji, posts: 0, qtyKg: 0, qtyOther: {}, askKg: [], nearestKm: null, earliest: null }));
    a.posts++;
    const k = KG_PER_UNIT[r.unit];
    if (k) a.qtyKg += r.quantity * k; else a.qtyOther[r.unit] = (a.qtyOther[r.unit] ?? 0) + r.quantity;
    if (r.price_per_kg != null) a.askKg.push(r.price_per_kg);
    if (r.km != null) a.nearestKm = a.nearestKm == null ? r.km : Math.min(a.nearestKm, r.km);
    if (r.available_from && (!a.earliest || r.available_from < a.earliest)) a.earliest = r.available_from;
  }
  return [...m.values()].sort((x, y) => y.posts - x.posts);
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 100) / 100 : null);

function finish(list: Agg[], district: string | null) {
  return list.map(a => ({
    itemId: a.itemId, item: { en: a.en, kn: a.kn, emoji: a.emoji }, posts: a.posts,
    quantityKg: Math.round(a.qtyKg), quantityOther: a.qtyOther,
    avgAskKg: avg(a.askKg), mandiKg: districtModalKg(a.itemId, district),
    nearestKm: a.nearestKm == null ? null : Math.round(a.nearestKm), earliest: a.earliest,
  }));
}

export function buyerInsights(u: User, maxKm: number) {
  const from = pointOf(u.lat, u.lng, u.district);
  const t = todayIST();
  const rows = getDb().prepare(`SELECT p.item_id,p.quantity,p.unit,p.price_per_kg,p.available_from,i.name_en,i.name_kn,i.emoji, dist_km(p.lat,p.lng,?,?) km
    FROM posts p JOIN items i ON i.id=p.item_id JOIN users f ON f.id=p.farmer_id
    WHERE p.status='active' AND p.expires_at>CURRENT_TIMESTAMP AND f.blocked=0`).all(from?.lat ?? null, from?.lng ?? null) as any[];
  const near = rows.filter(r => r.km == null || r.km <= maxKm);
  const now = near.filter(r => !r.available_from || r.available_from <= t);
  const soon = near.filter(r => r.available_from && r.available_from > t && r.available_from <= addDays(t, 45));
  return { maxKm, availableNow: finish(aggregate(now), u.district), comingSoon: finish(aggregate(soon), u.district).sort((a, b) => String(a.earliest).localeCompare(String(b.earliest))) };
}

export function farmerInsights(u: User) {
  const db = getDb();
  const from = pointOf(u.lat, u.lng, u.district);
  // districts within 100 km count as "near you"
  const nearDistricts = from ? DISTRICTS.filter(d => distanceKm(from.lat, from.lng, d.lat, d.lng) <= 100).map(d => d.key) : u.district ? [u.district] : [];
  const ph = nearDistricts.map(() => "?").join(",") || "''";
  const wanted = db.prepare(`SELECT s.item_id itemId, i.name_en en, i.name_kn kn, i.emoji, COUNT(DISTINCT s.user_id) buyers, COUNT(*) searches
    FROM searches s JOIN items i ON i.id=s.item_id WHERE s.created_at>=? AND s.district IN (${ph})
    GROUP BY s.item_id ORDER BY buyers DESC, searches DESC LIMIT 15`).all(addDays(todayIST(), -14), ...nearDistricts) as any[];
  const supply = db.prepare(`SELECT p.item_id itemId, COUNT(*) posts FROM posts p WHERE p.status='active' AND p.expires_at>CURRENT_TIMESTAMP AND p.district IN (${ph}) AND p.farmer_id<>? GROUP BY p.item_id`).all(...nearDistricts, u.id) as { itemId: number; posts: number }[];
  const supplyOf = new Map(supply.map(s => [s.itemId, s.posts]));
  const mine = db.prepare(`SELECT p.id, p.item_id, p.price_per_kg, p.price, p.unit, p.views, p.calls, i.name_en, i.name_kn, i.emoji,
      (SELECT COUNT(*) FROM chats c WHERE c.post_id=p.id AND EXISTS (SELECT 1 FROM messages m WHERE m.chat_id=c.id)) chats
    FROM posts p JOIN items i ON i.id=p.item_id WHERE p.farmer_id=? AND p.status='active'`).all(u.id) as any[];
  return {
    buyersWant: wanted.map(w => ({ ...w, item: { en: w.en, kn: w.kn, emoji: w.emoji }, otherSellersNear: supplyOf.get(w.itemId) ?? 0, mandiKg: districtModalKg(w.itemId, u.district) })),
    myPosts: mine.map(p => ({ postId: p.id, itemId: p.item_id, item: { en: p.name_en, kn: p.name_kn, emoji: p.emoji }, views: p.views, calls: p.calls, chats: p.chats,
      price: p.price, unit: p.unit, pricePerKg: p.price_per_kg, mandiKg: districtModalKg(p.item_id, u.district), otherSellersNear: supplyOf.get(p.item_id) ?? 0 })),
  };
}
