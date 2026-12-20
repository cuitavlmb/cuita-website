import { addDays, getDb, todayIST } from "./db";
import { findDistrict } from "./karnataka";

// Karnataka mandi prices from the government's Agmarknet data on data.gov.in. Prices are rupees per quintal
// (per animal for livestock, see items.price_basis).
//
// Main source: "Variety-wise Daily Market Prices Data of Commodity", which can be asked for any past date, so the
// first sync fills the last 30 days at once and later syncs re-read the last 3 days (mandis report late).
// Fallback: "Current Daily Price of Various Commodities from Various Markets (Mandi)" (today only).

const HIST = "35985678-0d79-46b4-9ed6-6f13308a1d24";
const CURRENT = "9ef84268-d588-465a-a308-a864a43d0070";
const histUrl = () => process.env.AGMARK_HIST_URL || `https://api.data.gov.in/resource/${HIST}`;
const currentUrl = () => process.env.AGMARK_URL || `https://api.data.gov.in/resource/${CURRENT}`;

const BACKFILL_DAYS = Number(process.env.PRICE_BACKFILL_DAYS || 30);
const RECENT_DAYS = 3;

type Rec = Record<string, unknown>;

/** "Ragi (Finger Millet)" and "ragi(finger millet)" become the same key. */
export const nameKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function itemMap(): Map<string, number> {
  const m = new Map<string, number>();
  const rows = getDb().prepare(`SELECT id,agmark_names FROM items WHERE agmark_names IS NOT NULL AND active=1 ORDER BY id`).all() as { id: number; agmark_names: string }[];
  for (const r of rows) for (const n of r.agmark_names.split("|")) if (nameKey(n)) m.set(nameKey(n), r.id);
  return m;
}

/** "20/12/2026" -> "2026-12-20" */
function isoDate(d: unknown): string | null {
  const s = String(d ?? "").trim();
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Field names differ in case between the two datasets (Commodity / commodity): read them lower-cased. */
const lower = (r: Rec): Rec => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.toLowerCase(), v]));

async function fetchAll(base: string, key: string, filters: Record<string, string>): Promise<Rec[]> {
  const out: Rec[] = [];
  for (let offset = 0; offset < 20000; offset += 1000) {
    const u = new URL(base);
    u.searchParams.set("api-key", key);
    u.searchParams.set("format", "json");
    u.searchParams.set("limit", "1000");
    u.searchParams.set("offset", String(offset));
    for (const [k, v] of Object.entries(filters)) u.searchParams.set(`filters[${k}]`, v);
    const res = await fetch(u, { signal: AbortSignal.timeout(90_000), headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`data.gov.in answered ${res.status}`);
    const j = await res.json();
    if (j.status === "error" || (j.message && /invalid|key/i.test(String(j.message)) && !Array.isArray(j.records))) throw new Error(`data.gov.in: ${j.message}`);
    const recs: Rec[] = Array.isArray(j.records) ? j.records.map(lower) : [];
    out.push(...recs);
    const total = Number(j.total) || 0;
    if (recs.length < 1000 || out.length >= total) break;
  }
  return out;
}

let running = false;

/** Fetch Karnataka prices (30-day backfill the first time, then the last 3 days) and store them. */
export async function syncPrices(): Promise<{ ok: boolean; rows: number; message: string }> {
  const key = process.env.DATA_GOV_API_KEY;
  if (!key) return { ok: false, rows: 0, message: "DATA_GOV_API_KEY is not set" };
  if (running) return { ok: false, rows: 0, message: "A sync is already running" };
  running = true;
  const db = getDb();
  const logId = Number(db.prepare(`INSERT INTO price_sync (started_at) VALUES (CURRENT_TIMESTAMP)`).run().lastInsertRowid);
  try {
    const empty = !(db.prepare(`SELECT 1 FROM prices LIMIT 1`).get());
    const today = todayIST();
    const days = Array.from({ length: empty ? BACKFILL_DAYS : RECENT_DAYS }, (_, i) => addDays(today, -i));
    const all: Rec[] = [];
    let source = "variety-wise", failedDays = 0, lastError = "";
    for (const day of days) {
      try { all.push(...await fetchAll(histUrl(), key, { State: "Karnataka", Arrival_Date: ddmmyyyy(day) })); }
      catch (e) { failedDays++; lastError = (e as Error).message; }
    }
    if (failedDays === days.length) {
      // the date-wise dataset is down: take today's prices from the other dataset
      source = "current";
      all.push(...await fetchAll(currentUrl(), key, { "state.keyword": "Karnataka" }));
    }

    const items = itemMap();
    const unmatched = new Map<string, number>();
    const ins = db.prepare(`INSERT INTO prices (item_id,commodity,variety,mandi,district,district_key,date,min_price,max_price,modal_price)
      VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(item_id,mandi,variety,date) DO UPDATE SET min_price=excluded.min_price,max_price=excluded.max_price,modal_price=excluded.modal_price`);
    let saved = 0;
    db.transaction(() => {
      for (const r of all) {
        if (r.state && nameKey(String(r.state)) !== "karnataka") continue;
        const commodity = String(r.commodity ?? "").trim();
        const date = isoDate(r.arrival_date);
        const modal = Number(r.modal_price);
        const market = String(r.market ?? "").trim();
        if (!commodity || !date || !market || !Number.isFinite(modal) || modal <= 0) continue;
        const itemId = items.get(nameKey(commodity));
        if (!itemId) { unmatched.set(commodity, (unmatched.get(commodity) ?? 0) + 1); continue; }
        const d = findDistrict(r.district as string);
        ins.run(itemId, commodity, r.variety ? String(r.variety) : "", market, (r.district as string) ?? null, d?.key ?? null, date,
          Number(r.min_price) || null, Number(r.max_price) || null, modal);
        saved++;
      }
      db.prepare(`DELETE FROM prices WHERE date < ?`).run(addDays(today, -180));
    })();
    const top = [...unmatched.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([n, c]) => `${n} (${c})`);
    const msg = `${all.length} records for ${days.length} day(s) from the ${source} dataset, ${saved} saved.`
      + (failedDays && source !== "current" ? ` ${failedDays} day(s) failed: ${lastError}.` : "")
      + (top.length ? ` Not matched to any item: ${top.join(", ")}` : "");
    db.prepare(`UPDATE price_sync SET finished_at=CURRENT_TIMESTAMP, ok=1, rows=?, message=? WHERE id=?`).run(saved, msg, logId);
    return { ok: true, rows: saved, message: msg };
  } catch (e) {
    const msg = (e as Error).message || String(e);
    db.prepare(`UPDATE price_sync SET finished_at=CURRENT_TIMESTAMP, ok=0, rows=0, message=? WHERE id=?`).run(msg, logId);
    return { ok: false, rows: 0, message: msg };
  } finally { running = false; }
}
