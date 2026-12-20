import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const db = getDb();
  const one = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  return NextResponse.json({
    admin: a.value.username,
    farmers: one(`SELECT COUNT(*) n FROM users WHERE role='farmer'`),
    buyers: one(`SELECT COUNT(*) n FROM users WHERE role='buyer'`),
    activePosts: one(`SELECT COUNT(*) n FROM posts WHERE status='active'`),
    soldPosts: one(`SELECT COUNT(*) n FROM posts WHERE status='sold'`),
    chats: one(`SELECT COUNT(*) n FROM chats WHERE EXISTS (SELECT 1 FROM messages m WHERE m.chat_id=chats.id)`),
    openReports: one(`SELECT COUNT(*) n FROM reports WHERE status='open'`),
    activeAds: one(`SELECT COUNT(*) n FROM ads WHERE active=1`),
    lastSync: db.prepare(`SELECT * FROM price_sync ORDER BY id DESC LIMIT 1`).get() ?? null,
  });
}
