// What may be typed in a marks box (the Marks Entry sheet): digits with at most one decimal point and two decimals,
// capped at the subject's maximum, or "Ab" for a student who was absent (counted as 0 marks).
export const ABSENT = "Ab";

export const isAbsentMark = (v: string | null | undefined) => String(v ?? "").trim().toLowerCase() === "ab";

/** Cleans what was typed. "a", "ab", "AB", " Ab " -> "Ab"; "12.345" -> "12.34"; above `max` -> `max`; "" stays "". */
export function cleanMark(val: string, max: number): string {
  const t = String(val ?? "").trim();
  if (/^ab?$/i.test(t)) return ABSENT;
  let v = t.replace(/[^0-9.]/g, "");
  const dot = v.indexOf(".");
  if (dot >= 0) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/[.]/g, "").slice(0, 2);
  if (v !== "" && v !== "." && parseFloat(v) > max) v = String(max);
  return v === "." ? "" : v;
}

/** The marks a cell counts for in a total: Ab counts as 0; empty or not a number gives null. */
export function markValue(raw: string | null | undefined): number | null {
  if (isAbsentMark(raw)) return 0;
  const n = parseFloat(String(raw ?? ""));
  return Number.isFinite(n) ? n : null;
}
