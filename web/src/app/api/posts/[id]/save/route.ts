import { NextRequest, NextResponse } from "next/server";
import { err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

// Buyer saves / unsaves a post. Body-less: POST toggles; returns the new state.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireUser(req, "buyer");
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  const db = getDb();
  if (!db.prepare(`SELECT 1 FROM posts WHERE id=? AND status IN ('active','sold')`).get(id)) return err(404, "Post not found.");
  const had = db.prepare(`DELETE FROM saved_posts WHERE user_id=? AND post_id=?`).run(a.value.id, id).changes > 0;
  if (!had) db.prepare(`INSERT INTO saved_posts (user_id,post_id) VALUES (?,?)`).run(a.value.id, id);
  return NextResponse.json({ saved: !had });
}
