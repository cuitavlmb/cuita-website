import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

// The user's notification list (price alerts, post expiry, admin messages) + unread chat count for the badge.
export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const db = getDb();
  const items = (db.prepare(`SELECT id,title,body,data,read_at,created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100`).all(a.value.id) as any[])
    .map(n => ({ ...n, data: n.data ? JSON.parse(n.data) : null }));
  const unreadChats = (db.prepare(`SELECT COUNT(*) n FROM messages m JOIN chats c ON c.id=m.chat_id WHERE (c.buyer_id=? OR c.farmer_id=?) AND m.sender_id<>? AND m.read_at IS NULL`).get(a.value.id, a.value.id, a.value.id) as { n: number }).n;
  return NextResponse.json({ notifications: items, unread: items.filter(n => !n.read_at).length, unreadChats });
}

// Mark all as read.
export async function POST(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  getDb().prepare(`UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE user_id=? AND read_at IS NULL`).run(a.value.id);
  return NextResponse.json({ ok: true });
}
