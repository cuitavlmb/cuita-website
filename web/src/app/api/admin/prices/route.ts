import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { syncPrices } from "@/lib/agmark";
import { getDb } from "@/lib/db";
import { firePriceAlerts } from "@/lib/scheduler";

export async function GET(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const db = getDb();
  return NextResponse.json({
    keySet: !!process.env.DATA_GOV_API_KEY,
    syncs: db.prepare(`SELECT * FROM price_sync ORDER BY id DESC LIMIT 20`).all(),
    days: db.prepare(`SELECT date, COUNT(*) rows, COUNT(DISTINCT item_id) items, COUNT(DISTINCT mandi) mandis FROM prices GROUP BY date ORDER BY date DESC LIMIT 30`).all(),
  });
}
// "Sync now" button.
export async function POST(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const r = await syncPrices();
  if (r.ok) firePriceAlerts();
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
