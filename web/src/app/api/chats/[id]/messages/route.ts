import { NextRequest, NextResponse } from "next/server";
import { body, err, requireUser } from "@/lib/auth";
import { chatFor, isBlockedBetween, MSG_SELECT, shapeMessage } from "@/lib/chats";
import { getDb } from "@/lib/db";
import { ownUploads } from "@/lib/media";
import { notify } from "@/lib/push";
import { latLng, text } from "@/lib/validate";

type Ctx = { params: Promise<{ id: string }> };

// Messages of a chat. ?after=<id> returns only newer ones (the app polls while the chat is open). Marks the other person's messages read.
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const c = chatFor(a.value, Number((await params).id));
  if (!c) return err(404, "Chat not found.");
  const db = getDb();
  const after = Number(req.nextUrl.searchParams.get("after") || 0);
  const rows = after
    ? db.prepare(`${MSG_SELECT} WHERE m.chat_id=? AND m.id>? ORDER BY m.id LIMIT 200`).all(c.id, after)
    : (db.prepare(`${MSG_SELECT} WHERE m.chat_id=? ORDER BY m.id DESC LIMIT 200`).all(c.id) as any[]).reverse();
  db.prepare(`UPDATE messages SET read_at=CURRENT_TIMESTAMP WHERE chat_id=? AND sender_id<>? AND read_at IS NULL`).run(c.id, a.value.id);
  const other = db.prepare(`SELECT id,name,village,district,verified FROM users WHERE id=?`).get(c.buyer_id === a.value.id ? c.farmer_id : c.buyer_id);
  // read receipts: newest message of mine the other person has read
  const seen = db.prepare(`SELECT MAX(id) id FROM messages WHERE chat_id=? AND sender_id=? AND read_at IS NOT NULL`).get(c.id, a.value.id) as { id: number | null };
  return NextResponse.json({ chat: { id: c.id, postId: c.post_id, other, blocked: isBlockedBetween(c.buyer_id, c.farmer_id) }, messages: (rows as any[]).map(shapeMessage), seenUpTo: seen.id });
}

// Send a text, a photo (uploadId), a voice note (uploadId) or a location (lat, lng + address in text).
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const c = chatFor(a.value, Number((await params).id));
  if (!c) return err(404, "Chat not found.");
  if (isBlockedBetween(c.buyer_id, c.farmer_id)) return err(403, "You cannot send messages in this chat.", "blocked");
  const b = await body(req);
  const type = b.type === "image" || b.type === "audio" || b.type === "location" ? b.type : "text";
  let uploadId: number | null = null;
  let lat: number | null = null, lng: number | null = null;
  const t = text(b.text, type === "location" ? 300 : 2000);
  if (type === "text") { if (!t) return err(400, "Message is empty."); }
  else if (type === "location") {
    [lat, lng] = latLng(b.lat, b.lng);
    if (lat == null) return err(400, "Location not found. Please try again.");
  } else {
    const up = ownUploads(a.value.id, [b.uploadId])[0];
    if (!up || up.kind !== type) return err(400, type === "image" ? "Photo not found. Please send again." : "Voice note not found. Please send again.");
    uploadId = up.id;
  }
  const db = getDb();
  const id = Number(db.prepare(`INSERT INTO messages (chat_id,sender_id,type,text,upload_id,lat,lng) VALUES (?,?,?,?,?,?,?)`)
    .run(c.id, a.value.id, type, type === "text" || type === "location" ? t : null, uploadId, lat, lng).lastInsertRowid);
  db.prepare(`UPDATE chats SET last_message_at=CURRENT_TIMESTAMP WHERE id=?`).run(c.id);
  const to = c.buyer_id === a.value.id ? c.farmer_id : c.buyer_id;
  const preview = type === "text" ? t!.slice(0, 120) : type === "image" ? "📷 Photo" : type === "location" ? `📍 ${t ?? "Location"}`.slice(0, 120) : "🎤 Voice message";
  notify([to], { title: a.value.name, body: preview, data: { type: "chat", chatId: String(c.id) } }, false);
  return NextResponse.json({ message: shapeMessage(db.prepare(`${MSG_SELECT} WHERE m.id=?`).get(id)) }, { status: 201 });
}
