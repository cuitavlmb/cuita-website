import { addDays, getDb, todayIST } from "./db";
import { distanceKm, findDistrict } from "./karnataka";

// Price numbers for the Market tab. Mandi prices are stored per quintal; the app shows per quintal and per kg.

export interface PriceSummary {
  date: string; mandis: number;
  basis: string;                                    // quintal | head (per animal) | other (mandi's own unit)
  min: number; max: number; modal: number;          // ₹ per quintal (or per animal / per mandi unit) across Karnataka on that date
  minKg: number | null; maxKg: number | null; modalKg: number | null;    // ₹ per kg, only when the basis is quintal
}

export function basisOf(itemId: number): string {
  return (getDb().prepare(`SELECT price_basis FROM items WHERE id=?`).get(itemId) as { price_basis: string } | undefined)?.price_basis ?? "quintal";
}

/** Karnataka-wide range on the latest date (within 15 days) that has data. */
export function mandiSummary(itemId: number): PriceSummary | null {
  const db = getDb();
  const last = db.prepare(`SELECT MAX(date) d FROM prices WHERE item_id=? AND date>=?`).get(itemId, addDays(todayIST(), -15)) as { d: string | null };
  if (!last.d) return null;
  const r = db.prepare(`SELECT COUNT(DISTINCT mandi) n, MIN(COALESCE(min_price,modal_price)) mn, MAX(COALESCE(max_price,modal_price)) mx, AVG(modal_price) md
    FROM prices WHERE item_id=? AND date=?`).get(itemId, last.d) as { n: number; mn: number; mx: number; md: number };
  const r0 = (v: number) => Math.round(v);
  const basis = basisOf(itemId);
  const kg = (v: number) => (basis === "quintal" ? Math.round(v) / 100 : null);
  return { date: last.d, mandis: r.n, basis, min: r0(r.mn), max: r0(r.mx), modal: r0(r.md), minKg: kg(r.mn), maxKg: kg(r.mx), modalKg: kg(r.md) };
}

/** Asking prices in active app posts: per kg when the unit is a weight, else per unit of the most common unit. */
export function appPriceRange(itemId: number): { min: number; max: number; avg: number; unit: string; posts: number } | null {
  const db = getDb();
  const kg = db.prepare(`SELECT COUNT(*) n, MIN(price_per_kg) mn, MAX(price_per_kg) mx, AVG(price_per_kg) av FROM posts WHERE item_id=? AND status='active' AND price_per_kg IS NOT NULL`).get(itemId) as any;
  if (kg.n > 0) return { min: kg.mn, max: kg.mx, avg: Math.round(kg.av * 100) / 100, unit: "kg", posts: kg.n };
  const u = db.prepare(`SELECT unit, COUNT(*) n, MIN(price) mn, MAX(price) mx, AVG(price) av FROM posts WHERE item_id=? AND status='active' GROUP BY unit ORDER BY n DESC LIMIT 1`).get(itemId) as any;
  return u ? { min: u.mn, max: u.mx, avg: Math.round(u.av), unit: u.unit, posts: u.n } : null;
}

/** Latest price at each mandi (last 15 days), nearest first when we know where the user is. */
export function mandiList(itemId: number, from: { lat: number; lng: number } | null) {
  const rows = getDb().prepare(`SELECT p.mandi, p.district, p.district_key, p.variety, p.date, p.min_price, p.max_price, p.modal_price
    FROM prices p JOIN (SELECT mandi, MAX(date) d FROM prices WHERE item_id=? AND date>=? GROUP BY mandi) l ON l.mandi=p.mandi AND l.d=p.date
    WHERE p.item_id=? ORDER BY p.modal_price DESC`).all(itemId, addDays(todayIST(), -15), itemId) as any[];
  const seen = new Set<string>();
  const perKg = basisOf(itemId) === "quintal";
  const out = [];
  for (const r of rows) {
    if (seen.has(r.mandi)) continue;          // one row per mandi (the top variety)
    seen.add(r.mandi);
    const d = findDistrict(r.district_key || r.district);
    const km = from && d ? Math.round(distanceKm(from.lat, from.lng, d.lat, d.lng)) : null;
    out.push({ mandi: r.mandi, district: d?.key ?? null, districtEn: d?.en ?? r.district, districtKn: d?.kn ?? r.district, variety: r.variety || null, date: r.date,
      min: r.min_price, max: r.max_price, modal: r.modal_price, modalKg: perKg ? Math.round(r.modal_price) / 100 : null, km });
  }
  out.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9) || b.modal - a.modal);
  return out;
}

/** Average modal price per day for the last `days` days (₹/quintal). */
export function trend(itemId: number, days = 30) {
  return getDb().prepare(`SELECT date, ROUND(AVG(modal_price)) modal, MIN(COALESCE(min_price,modal_price)) min, MAX(COALESCE(max_price,modal_price)) max
    FROM prices WHERE item_id=? AND date>=? GROUP BY date ORDER BY date`).all(itemId, addDays(todayIST(), -days));
}

/** Modal ₹/kg in or near one district (latest 15 days), for alerts and insights; falls back to Karnataka average. */
export function districtModalKg(itemId: number, districtKey: string | null): number | null {
  if (basisOf(itemId) !== "quintal") return null;
  const db = getDb();
  if (districtKey) {
    const r = db.prepare(`SELECT AVG(modal_price) m FROM prices WHERE item_id=? AND district_key=? AND date=(SELECT MAX(date) FROM prices WHERE item_id=? AND district_key=? AND date>=?)`)
      .get(itemId, districtKey, itemId, districtKey, addDays(todayIST(), -15)) as { m: number | null };
    if (r.m) return Math.round(r.m) / 100;
  }
  const s = mandiSummary(itemId);
  return s ? s.modalKg : null;
}
