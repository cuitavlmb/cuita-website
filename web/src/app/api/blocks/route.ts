import { NextRequest, NextResponse } from "next/server";
import { body, err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

// Block / unblock a person: they cannot chat or call, and a blocked farmer's posts disappear from the buyer's feed.
export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const rows = getDb().prepare(`SELECT u.id,u.name,u.village,b.created_at FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=? ORDER BY b.created_at DESC`).all(a.value.id);
  return NextResponse.json({ blocked: rows });
}
export async function POST(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const id = Number(b.userId);
  if (!id || id === a.value.id || !getDb().prepare(`SELECT 1 FROM users WHERE id=?`).get(id)) return err(400, "Person not found.");
  if (b.block === false) getDb().prepare(`DELETE FROM blocks WHERE user_id=? AND blocked_id=?`).run(a.value.id, id);
  else getDb().prepare(`INSERT INTO blocks (user_id,blocked_id) VALUES (?,?) ON CONFLICT DO NOTHING`).run(a.value.id, id);
  return NextResponse.json({ blocked: b.block !== false });
}
