import { findDistrict } from "./karnataka";

/** Trimmed string up to max chars, or null when empty. */
export function str(v: unknown, max = 200): string | null {
  if (v == null) return null;
  const s = String(v).replace(/\s+/g, " ").trim().slice(0, max);
  return s || null;
}
/** Multi-line text (keeps line breaks). */
export function text(v: unknown, max = 2000): string | null {
  if (v == null) return null;
  const s = String(v).replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
  return s || null;
}
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
/** District key from any spelling, or null. */
export function districtKey(v: unknown): string | null {
  return findDistrict(str(v, 60))?.key ?? null;
}
export function isDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + "T00:00:00Z"));
}
/** Lat/lng inside (roughly) India, else nulls. */
export function latLng(lat: unknown, lng: unknown): [number | null, number | null] {
  const a = num(lat), b = num(lng);
  if (a == null || b == null || a < 6 || a > 37 || b < 68 || b > 98) return [null, null];
  return [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5];
}
