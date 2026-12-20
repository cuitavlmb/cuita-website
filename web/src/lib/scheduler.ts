import { syncPrices } from "./agmark";
import { addDays, getDb, todayIST } from "./db";
import { districtModalKg } from "./prices";
import { notify } from "./push";

// Background jobs, started once per server process from src/instrumentation.ts:
//  - fetch mandi prices every SYNC_HOURS (data.gov.in adds the day's records during the day)
//  - mark posts past their expiry as expired; remind farmers 3 days before
//  - fire price alerts (once a day each)

const SYNC_HOURS = Number(process.env.PRICE_SYNC_HOURS || 4);

export function expirePosts(): number {
  const db = getDb();
  const soon = db.prepare(`SELECT p.id, p.farmer_id, i.name_en, i.name_kn FROM posts p JOIN items i ON i.id=p.item_id
    WHERE p.status='active' AND p.expiry_reminded=0 AND p.expires_at <= ?`).all(addDays(todayIST(), 3) + " 23:59:59") as any[];
  for (const p of soon) {
    db.prepare(`UPDATE posts SET expiry_reminded=1 WHERE id=?`).run(p.id);
    notify([p.farmer_id], { title: `${p.name_kn} / ${p.name_en}`, body: "ನಿಮ್ಮ ಜಾಹೀರಾತು 3 ದಿನದಲ್ಲಿ ಮುಗಿಯುತ್ತದೆ. ಮುಂದುವರಿಸಲು 'Renew' ಒತ್ತಿ. Your post ends in 3 days. Tap Renew to keep it.", data: { type: "post", postId: String(p.id) } });
  }
  return db.prepare(`UPDATE posts SET status='expired' WHERE status='active' AND expires_at <= CURRENT_TIMESTAMP`).run().changes;
}

export function firePriceAlerts(): number {
  const db = getDb();
  const t = todayIST();
  const alerts = db.prepare(`SELECT pa.*, i.name_en, i.name_kn FROM price_alerts pa JOIN items i ON i.id=pa.item_id WHERE pa.last_fired_on IS NULL OR pa.last_fired_on < ?`).all(t) as any[];
  let fired = 0;
  for (const a of alerts) {
    const kg = districtModalKg(a.item_id, a.district);
    if (kg == null) continue;
    if (a.direction === "above" ? kg < a.price_per_kg : kg > a.price_per_kg) continue;
    db.prepare(`UPDATE price_alerts SET last_fired_on=? WHERE id=?`).run(t, a.id);
    notify([a.user_id], { title: `${a.name_kn} ₹${kg}/kg`, body: `${a.name_en}: mandi price is now ₹${kg} per kg (${a.direction} ₹${a.price_per_kg}).`, data: { type: "price", itemId: String(a.item_id) } });
    fired++;
  }
  return fired;
}

async function tick() {
  try {
    expirePosts();
    const last = getDb().prepare(`SELECT MAX(started_at) t FROM price_sync`).get() as { t: string | null };
    const due = !last.t || Date.now() - Date.parse(last.t.replace(" ", "T") + "Z") > SYNC_HOURS * 3600_000;
    if (due && process.env.DATA_GOV_API_KEY) {
      const r = await syncPrices();
      console.log("[prices]", r.message);
      if (r.ok) firePriceAlerts();
    }
  } catch (e) { console.error("[scheduler]", (e as Error).message); }
}

const g = globalThis as typeof globalThis & { _farmScheduler?: NodeJS.Timeout };
export function startScheduler() {
  if (g._farmScheduler || process.env.SCHEDULER_DISABLED === "1") return;
  g._farmScheduler = setInterval(tick, 10 * 60_000);
  setTimeout(tick, 15_000);
}
