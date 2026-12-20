import { NextRequest, NextResponse } from "next/server";
import { body, err, requireUser } from "@/lib/auth";
import { chatList, isBlockedBetween } from "@/lib/chats";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  return NextResponse.json({ chats: chatList(a.value) });
}

// Buyer opens (or reopens) the chat about one post.
export async function POST(req: NextRequest) {
  const a = requireUser(req, "buyer");
  if (!a.ok) return a.response;
  const postId = Number((await body(req)).postId);
  const db = getDb();
  const p = db.prepare(`SELECT p.farmer_id FROM posts p JOIN users u ON u.id=p.farmer_id WHERE p.id=? AND p.status IN ('active','sold') AND u.blocked=0`).get(postId) as { farmer_id: number } | undefined;
  if (!p) return err(404, "This post is no longer available.");
  if (isBlockedBetween(a.value.id, p.farmer_id)) return err(403, "You cannot contact this person.");
  db.prepare(`INSERT INTO chats (post_id,buyer_id,farmer_id) VALUES (?,?,?) ON CONFLICT(post_id,buyer_id) DO NOTHING`).run(postId, a.value.id, p.farmer_id);
  const c = db.prepare(`SELECT id FROM chats WHERE post_id=? AND buyer_id=?`).get(postId, a.value.id) as { id: number };
  return NextResponse.json({ chatId: c.id });
}
