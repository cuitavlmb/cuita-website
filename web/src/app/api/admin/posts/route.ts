import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPostRow, shapeRows } from "@/lib/posts";

export async function GET(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status") || null;
  const q = `%${(sp.get("q") || "").trim().toLowerCase()}%`;
  const ids = getDb().prepare(`SELECT p.id FROM posts p JOIN items i ON i.id=p.item_id JOIN users u ON u.id=p.farmer_id
    WHERE (? IS NULL OR p.status=?) AND (lower(i.name_en) LIKE ? OR i.name_kn LIKE ? OR lower(u.name) LIKE ? OR IFNULL(u.phone,'') LIKE ?)
    ORDER BY p.id DESC LIMIT 300`).all(status, status, q, q, q, q) as { id: number }[];
  const db = getDb();
  const posts = shapeRows(ids.map(r => getPostRow(r.id))).map(p => ({ ...p, farmerPhone: (db.prepare(`SELECT phone FROM users WHERE id=?`).get(p.farmer.id) as any)?.phone }));
  return NextResponse.json({ posts });
}
