import { NextRequest, NextResponse } from "next/server";
import { body, err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { pointOf } from "@/lib/karnataka";
import { getPostRow, newExpiry, perKg, postFields, setMedia, shapeRows } from "@/lib/posts";
import { mandiSummary } from "@/lib/prices";

type Ctx = { params: Promise<{ id: string }> };

// A buyer sees any active/sold post (not from a blocked farmer); a farmer sees only their own posts.
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const u = a.value;
  const id = Number((await params).id);
  const db = getDb();
  const row = getPostRow(id, pointOf(u.lat, u.lng, u.district));
  if (!row) return err(404, "Post not found.");
  if (u.role === "farmer") {
    if (row.farmer_id !== u.id) return err(403, "You can see only your own posts.", "not_yours");
  } else {
    const farmer = db.prepare(`SELECT blocked FROM users WHERE id=?`).get(row.farmer_id) as { blocked: number };
    const blocked = db.prepare(`SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)`).get(u.id, row.farmer_id, row.farmer_id, u.id);
    if (!["active", "sold"].includes(row.status) || farmer.blocked || blocked) return err(404, "This post is no longer available.", "gone");
    db.prepare(`UPDATE posts SET views=views+1 WHERE id=?`).run(id);
  }
  const post = shapeRows([row])[0];
  const extra = u.role === "buyer" ? {
    saved: !!db.prepare(`SELECT 1 FROM saved_posts WHERE user_id=? AND post_id=?`).get(u.id, id),
    chatId: (db.prepare(`SELECT id FROM chats WHERE post_id=? AND buyer_id=?`).get(id, u.id) as { id: number } | undefined)?.id ?? null,
    farmerPosts: (db.prepare(`SELECT COUNT(*) n FROM posts WHERE farmer_id=? AND status='active'`).get(row.farmer_id) as { n: number }).n,
  } : {
    chats: (db.prepare(`SELECT COUNT(*) n FROM chats WHERE post_id=?`).get(id) as { n: number }).n,
  };
  return NextResponse.json({ post, mandi: mandiSummary(row.item_id), ...extra });
}

// Farmer edits their post, marks it sold / available again, or renews it for 30 more days (renew: true).
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const a = requireUser(req, "farmer");
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  const db = getDb();
  const cur = db.prepare(`SELECT farmer_id,status,price,unit FROM posts WHERE id=?`).get(id) as { farmer_id: number; status: string; price: number; unit: string } | undefined;
  if (!cur || cur.status === "deleted") return err(404, "Post not found.");
  if (cur.farmer_id !== a.value.id) return err(403, "You can change only your own posts.", "not_yours");
  if (cur.status === "removed") return err(403, "This post was removed by the admin.", "removed");
  const b = await body(req);
  const f = postFields(b, a.value, false);
  if ("error" in f) return err(400, f.error, f.field);
  const cols = f.cols;
  if (b.status === "sold" || b.status === "active") cols.status = b.status;
  if (b.renew || (b.status === "active" && cur.status !== "active")) { cols.status = "active"; cols.expires_at = newExpiry(); cols.expiry_reminded = 0; }
  if ("price" in cols || "unit" in cols) cols.price_per_kg = perKg((cols.price ?? cur.price) as number, (cols.unit ?? cur.unit) as string);
  db.transaction(() => {
    const keys = Object.keys(cols);
    if (keys.length) db.prepare(`UPDATE posts SET ${keys.map(k => `${k}=?`).join(",")}, updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(...keys.map(k => cols[k] as any), id);
    if (f.media) setMedia(id, f.media);
  })();
  return NextResponse.json({ post: shapeRows([getPostRow(id)])[0] });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const a = requireUser(req, "farmer");
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  const r = getDb().prepare(`UPDATE posts SET status='deleted', updated_at=CURRENT_TIMESTAMP WHERE id=? AND farmer_id=? AND status<>'deleted'`).run(id, a.value.id);
  if (!r.changes) return err(404, "Post not found.");
  return NextResponse.json({ ok: true });
}
