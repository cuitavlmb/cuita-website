import { NextRequest, NextResponse } from "next/server";
import { err, requireUser } from "@/lib/auth";
import { chatFor, isBlockedBetween } from "@/lib/chats";
import { getDb } from "@/lib/db";

// Phone number of the other person in a chat (Call button in the chat screen; farmers can call buyers back too).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const c = chatFor(a.value, Number((await params).id));
  if (!c) return err(404, "Chat not found.");
  if (isBlockedBetween(c.buyer_id, c.farmer_id)) return err(403, "You cannot contact this person.");
  const other = getDb().prepare(`SELECT phone FROM users WHERE id=? AND blocked=0`).get(c.buyer_id === a.value.id ? c.farmer_id : c.buyer_id) as { phone: string | null } | undefined;
  if (!other?.phone) return err(404, "This person has not added a phone number.");
  if (a.value.id === c.buyer_id) getDb().prepare(`UPDATE posts SET calls=calls+1 WHERE id=?`).run(c.post_id);
  return NextResponse.json({ phone: other.phone });
}
