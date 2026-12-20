import { NextRequest, NextResponse } from "next/server";
import { err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

// The farmer's phone number is given only when a buyer taps Call (it is never in the feed).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireUser(req, "buyer");
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  const db = getDb();
  const row = db.prepare(`SELECT p.farmer_id, u.phone, u.blocked FROM posts p JOIN users u ON u.id=p.farmer_id WHERE p.id=? AND p.status IN ('active','sold')`).get(id) as { farmer_id: number; phone: string | null; blocked: number } | undefined;
  if (!row || row.blocked) return err(404, "This post is no longer available.");
  if (db.prepare(`SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)`).get(a.value.id, row.farmer_id, row.farmer_id, a.value.id)) return err(403, "You cannot contact this person.");
  if (!row.phone) return err(404, "This farmer has not added a phone number. Please use chat.");
  db.prepare(`UPDATE posts SET calls=calls+1 WHERE id=?`).run(id);
  return NextResponse.json({ phone: row.phone });
}
