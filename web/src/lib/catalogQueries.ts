import { getDb } from "./db";
import { fileUrl } from "./media";

export interface ItemRow { id: number; key: string; market_id: number; name_en: string; name_kn: string; emoji: string | null; image: string | null; default_unit: string; has_mandi_price: number; price_basis: string }

export const ITEM_COLS = `i.id,i.key,i.market_id,i.name_en,i.name_kn,i.emoji,i.image,i.default_unit,(i.agmark_names IS NOT NULL) AS has_mandi_price,i.price_basis`;

export const imageUrl = (image: string | null) => (image ? (image.startsWith("/") || image.startsWith("http") ? image : fileUrl(image)) : null);

export function marketsWithCounts() {
  return (getDb().prepare(`SELECT m.id,m.key,m.name_en,m.name_kn,m.emoji,m.image,
      (SELECT COUNT(*) FROM items i WHERE i.market_id=m.id AND i.active=1) items
    FROM markets m WHERE m.active=1 ORDER BY m.sort,m.id`).all() as any[]).map(m => ({ ...m, image: imageUrl(m.image) }));
}

export function itemsOfMarket(marketId: number): ItemRow[] {
  return (getDb().prepare(`SELECT ${ITEM_COLS} FROM items i WHERE i.market_id=? AND i.active=1 ORDER BY i.id`).all(marketId) as ItemRow[]).map(i => ({ ...i, image: imageUrl(i.image) }));
}

export function itemById(id: number): ItemRow | undefined {
  const i = getDb().prepare(`SELECT ${ITEM_COLS} FROM items i WHERE i.id=? AND i.active=1`).get(id) as ItemRow | undefined;
  return i ? { ...i, image: imageUrl(i.image) } : undefined;
}
