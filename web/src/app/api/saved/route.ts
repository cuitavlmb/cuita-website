import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { pointOf } from "@/lib/karnataka";
import { getPostRow, shapeRows } from "@/lib/posts";

export async function GET(req: NextRequest) {
  const a = requireUser(req, "buyer");
  if (!a.ok) return a.response;
  const from = pointOf(a.value.lat, a.value.lng, a.value.district);
  const ids = getDb().prepare(`SELECT s.post_id FROM saved_posts s JOIN posts p ON p.id=s.post_id WHERE s.user_id=? AND p.status IN ('active','sold') ORDER BY s.created_at DESC`).all(a.value.id) as { post_id: number }[];
  return NextResponse.json({ posts: shapeRows(ids.map(r => getPostRow(r.post_id, from))) });
}
