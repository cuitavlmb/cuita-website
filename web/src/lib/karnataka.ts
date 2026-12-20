// Karnataka districts with an approximate centre point. Used for "nearest first" when a user or a mandi has no GPS point,
// and to map the district names Agmarknet uses (old spellings) onto ours.
export interface District { key: string; en: string; kn: string; lat: number; lng: number; aliases: string[] }

export const DISTRICTS: District[] = [
  { key: "bagalkot", en: "Bagalkot", kn: "ಬಾಗಲಕೋಟೆ", lat: 16.18, lng: 75.7, aliases: ["bagalkote"] },
  { key: "ballari", en: "Ballari", kn: "ಬಳ್ಳಾರಿ", lat: 15.14, lng: 76.92, aliases: ["bellary"] },
  { key: "belagavi", en: "Belagavi", kn: "ಬೆಳಗಾವಿ", lat: 15.85, lng: 74.5, aliases: ["belgaum"] },
  { key: "bengaluru_urban", en: "Bengaluru Urban", kn: "ಬೆಂಗಳೂರು ನಗರ", lat: 12.97, lng: 77.59, aliases: ["bangalore", "bengaluru", "bangalore urban"] },
  { key: "bengaluru_rural", en: "Bengaluru Rural", kn: "ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ", lat: 13.28, lng: 77.54, aliases: ["bangalore rural", "bangalore(rural)"] },
  { key: "bidar", en: "Bidar", kn: "ಬೀದರ್", lat: 17.91, lng: 77.52, aliases: [] },
  { key: "chamarajanagar", en: "Chamarajanagar", kn: "ಚಾಮರಾಜನಗರ", lat: 11.92, lng: 76.94, aliases: ["chamrajnagar", "chamarajnagar"] },
  { key: "chikkaballapur", en: "Chikkaballapur", kn: "ಚಿಕ್ಕಬಳ್ಳಾಪುರ", lat: 13.43, lng: 77.73, aliases: ["chikkaballapura", "chickballapur"] },
  { key: "chikkamagaluru", en: "Chikkamagaluru", kn: "ಚಿಕ್ಕಮಗಳೂರು", lat: 13.32, lng: 75.77, aliases: ["chikmagalur", "chikkamagalur"] },
  { key: "chitradurga", en: "Chitradurga", kn: "ಚಿತ್ರದುರ್ಗ", lat: 14.23, lng: 76.4, aliases: [] },
  { key: "dakshina_kannada", en: "Dakshina Kannada", kn: "ದಕ್ಷಿಣ ಕನ್ನಡ", lat: 12.87, lng: 74.88, aliases: ["mangalore", "mangaluru", "dakshin kannad"] },
  { key: "davanagere", en: "Davanagere", kn: "ದಾವಣಗೆರೆ", lat: 14.46, lng: 75.92, aliases: ["davangere"] },
  { key: "dharwad", en: "Dharwad", kn: "ಧಾರವಾಡ", lat: 15.46, lng: 75.01, aliases: ["hubli", "dharwar"] },
  { key: "gadag", en: "Gadag", kn: "ಗದಗ", lat: 15.43, lng: 75.63, aliases: [] },
  { key: "hassan", en: "Hassan", kn: "ಹಾಸನ", lat: 13.0, lng: 76.1, aliases: [] },
  { key: "haveri", en: "Haveri", kn: "ಹಾವೇರಿ", lat: 14.79, lng: 75.4, aliases: [] },
  { key: "kalaburagi", en: "Kalaburagi", kn: "ಕಲಬುರಗಿ", lat: 17.33, lng: 76.83, aliases: ["gulbarga"] },
  { key: "kodagu", en: "Kodagu", kn: "ಕೊಡಗು", lat: 12.42, lng: 75.74, aliases: ["madikeri", "coorg"] },
  { key: "kolar", en: "Kolar", kn: "ಕೋಲಾರ", lat: 13.14, lng: 78.13, aliases: [] },
  { key: "koppal", en: "Koppal", kn: "ಕೊಪ್ಪಳ", lat: 15.35, lng: 76.15, aliases: [] },
  { key: "mandya", en: "Mandya", kn: "ಮಂಡ್ಯ", lat: 12.52, lng: 76.9, aliases: [] },
  { key: "mysuru", en: "Mysuru", kn: "ಮೈಸೂರು", lat: 12.3, lng: 76.64, aliases: ["mysore"] },
  { key: "raichur", en: "Raichur", kn: "ರಾಯಚೂರು", lat: 16.2, lng: 77.36, aliases: [] },
  { key: "ramanagara", en: "Ramanagara", kn: "ರಾಮನಗರ", lat: 12.72, lng: 77.28, aliases: ["ramanagar"] },
  { key: "shivamogga", en: "Shivamogga", kn: "ಶಿವಮೊಗ್ಗ", lat: 13.93, lng: 75.57, aliases: ["shimoga"] },
  { key: "tumakuru", en: "Tumakuru", kn: "ತುಮಕೂರು", lat: 13.34, lng: 77.1, aliases: ["tumkur"] },
  { key: "udupi", en: "Udupi", kn: "ಉಡುಪಿ", lat: 13.34, lng: 74.75, aliases: [] },
  { key: "uttara_kannada", en: "Uttara Kannada", kn: "ಉತ್ತರ ಕನ್ನಡ", lat: 14.8, lng: 74.13, aliases: ["karwar", "karwar(uttar kannad)", "uttar kannad", "sirsi"] },
  { key: "vijayapura", en: "Vijayapura", kn: "ವಿಜಯಪುರ", lat: 16.83, lng: 75.71, aliases: ["bijapur"] },
  { key: "yadgir", en: "Yadgir", kn: "ಯಾದಗಿರಿ", lat: 16.77, lng: 77.14, aliases: ["yadgiri"] },
  { key: "vijayanagara", en: "Vijayanagara", kn: "ವಿಜಯನಗರ", lat: 15.27, lng: 76.39, aliases: ["hospet", "hosapete"] },
];

const byName = new Map<string, District>();
for (const d of DISTRICTS) for (const n of [d.key, d.en, d.kn, ...d.aliases]) byName.set(n.toLowerCase().replace(/\s+/g, " ").trim(), d);

/** Our district for a name as Agmarknet or a user writes it, or null. */
export function findDistrict(name: string | null | undefined): District | null {
  if (!name) return null;
  const n = String(name).toLowerCase().replace(/\s+/g, " ").trim();
  return byName.get(n) ?? byName.get(n.replace(/_/g, " ")) ?? byName.get(n.replace(/\(.*\)/, "").trim()) ?? null;
}

/** Great-circle distance in km. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Best known point for a user/post: GPS if given, else the district centre. */
export function pointOf(lat: unknown, lng: unknown, district: string | null | undefined): { lat: number; lng: number } | null {
  const la = Number(lat), ln = Number(lng);
  if (lat != null && lng != null && Number.isFinite(la) && Number.isFinite(ln) && !(la === 0 && ln === 0)) return { lat: la, lng: ln };
  const d = findDistrict(district);
  return d ? { lat: d.lat, lng: d.lng } : null;
}
