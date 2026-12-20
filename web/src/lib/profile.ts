import { districtKey, latLng, str } from "./validate";

/** Profile fields from a request body (only the ones present). */
export function profileFields(b: Record<string, any>) {
  const out: Record<string, unknown> = {};
  if ("name" in b) out.name = str(b.name, 80);
  if ("village" in b) out.village = str(b.village, 80);
  if ("taluk" in b) out.taluk = str(b.taluk, 80);
  if ("district" in b) out.district = districtKey(b.district);
  if ("lat" in b || "lng" in b) { const [la, ln] = latLng(b.lat, b.lng); out.lat = la; out.lng = ln; }
  if ("lang" in b) out.lang = b.lang === "en" ? "en" : "kn";
  return out;
}
