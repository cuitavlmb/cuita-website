import { NextRequest, NextResponse } from "next/server";
import { body, err, requireAdmin } from "@/lib/auth";
import { UNITS } from "@/lib/catalog";
import { getDb } from "@/lib/db";
import { str } from "@/lib/validate";

export async function GET(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const db = getDb();
  return NextResponse.json({
    markets: db.prepare(`SELECT * FROM markets ORDER BY sort,id`).all(),
    items: db.prepare(`SELECT i.*, (SELECT MAX(date) FROM prices p WHERE p.item_id=i.id) last_price_date FROM items i ORDER BY i.market_id, i.id`).all(),
  });
}

// Add a new item to a market.
export async function POST(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const en = str(b.name_en, 60), kn = str(b.name_kn, 60);
  if (!en || !kn) return err(400, "English and Kannada names are needed.");
  const db = getDb();
  if (!db.prepare(`SELECT 1 FROM markets WHERE id=?`).get(Number(b.market_id))) return err(400, "Choose a market.");
  const key = en.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") + "_" + Date.now().toString(36);
  const unit = UNITS.includes(b.default_unit) ? b.default_unit : "kg";
  const id = db.prepare(`INSERT INTO items (key,market_id,name_en,name_kn,emoji,default_unit,agmark_names) VALUES (?,?,?,?,?,?,?)`)
    .run(key, Number(b.market_id), en, kn, str(b.emoji, 8), unit, str(b.agmark_names, 300)).lastInsertRowid;
  return NextResponse.json({ id: Number(id) }, { status: 201 });
}
