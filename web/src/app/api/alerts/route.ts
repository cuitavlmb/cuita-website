import { NextRequest, NextResponse } from "next/server";
import { body, err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { districtKey, num } from "@/lib/validate";

// Price alerts: "tell me when tomato in my district goes above ₹X per kg". Checked after each price sync.
export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const rows = getDb().prepare(`SELECT pa.id,pa.item_id itemId,pa.district,pa.direction,pa.price_per_kg pricePerKg,pa.last_fired_on lastFiredOn,
      i.name_en,i.name_kn,i.emoji FROM price_alerts pa JOIN items i ON i.id=pa.item_id WHERE pa.user_id=? ORDER BY pa.id DESC`).all(a.value.id);
  return NextResponse.json({ alerts: rows });
}
export async function POST(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const db = getDb();
  const item = db.prepare(`SELECT id FROM items WHERE id=? AND agmark_names IS NOT NULL AND price_basis='quintal'`).get(Number(b.itemId));
  if (!item) return err(400, "Price alerts work only for crops with mandi prices per quintal.");
  const price = num(b.pricePerKg);
  if (price == null || price <= 0) return err(400, "Please enter a price per kg.");
  const direction = b.direction === "below" ? "below" : "above";
  if ((db.prepare(`SELECT COUNT(*) n FROM price_alerts WHERE user_id=?`).get(a.value.id) as { n: number }).n >= 20) return err(400, "You can have at most 20 alerts.");
  const id = db.prepare(`INSERT INTO price_alerts (user_id,item_id,district,direction,price_per_kg) VALUES (?,?,?,?,?)`)
    .run(a.value.id, Number(b.itemId), districtKey(b.district) ?? a.value.district, direction, price).lastInsertRowid;
  return NextResponse.json({ id: Number(id) }, { status: 201 });
}
