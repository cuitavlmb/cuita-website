// PEN number (Permanent Education Number) and "Other details" on a student. The browser and the app already limit what can be typed;
// the server cleans the values again so nothing else can be stored.
export const PEN_MAX = 11;
export const OTHER_DETAILS_MAX = 500;

/** Digits only, at most 11. Empty -> null. */
export function cleanPen(v: unknown): string | null {
  const d = String(v ?? "").replace(/\D/g, "").slice(0, PEN_MAX);
  return d || null;
}

/** Father's Aadhaar (optional): 12 digits stored as XXXX-XXXX-XXXX. Empty -> null; anything else that is not 12 digits -> undefined (invalid). */
export function cleanFatherAadhaar(v: unknown): string | null | undefined {
  const d = String(v ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.length !== 12) return undefined;
  return `${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8, 12)}`;
}

/** Free text, line breaks kept, trimmed, at most 500 characters. Empty -> null. */
export function cleanOtherDetails(v: unknown): string | null {
  const t = String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, OTHER_DETAILS_MAX);
  return t || null;
}
