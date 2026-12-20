import { getDb } from "./db";
import { fileUrl } from "./media";
import type { User } from "./auth";

export interface ChatRow { id: number; post_id: number; buyer_id: number; farmer_id: number }

/** The chat if this user is one of its two people. */
export function chatFor(user: User, chatId: number): ChatRow | null {
  const c = getDb().prepare(`SELECT id,post_id,buyer_id,farmer_id FROM chats WHERE id=?`).get(chatId) as ChatRow | undefined;
  return c && (c.buyer_id === user.id || c.farmer_id === user.id) ? c : null;
}

export function isBlockedBetween(a: number, b: number): boolean {
  return !!getDb().prepare(`SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)`).get(a, b, b, a);
}

export function shapeMessage(r: any) {
  return { id: r.id, chatId: r.chat_id, senderId: r.sender_id, type: r.type, text: r.text, url: r.filename ? fileUrl(r.filename) : null,
    lat: r.lat ?? null, lng: r.lng ?? null, readAt: r.read_at, createdAt: r.created_at };
}

export const MSG_SELECT = `SELECT m.*, up.filename FROM messages m LEFT JOIN uploads up ON up.id=m.upload_id`;

export function chatList(user: User) {
  const rows = getDb().prepare(`SELECT c.id, c.post_id, c.buyer_id, c.farmer_id, c.last_message_at,
      o.id other_id, o.name other_name, o.village other_village, o.district other_district, o.verified other_verified,
      i.name_en item_en, i.name_kn item_kn, i.emoji item_emoji, p.status post_status, p.price, p.unit,
      (SELECT up.filename FROM post_media pm JOIN uploads up ON up.id=pm.upload_id WHERE pm.post_id=p.id AND up.kind='image' ORDER BY pm.sort LIMIT 1) photo,
      (SELECT COUNT(*) FROM messages m WHERE m.chat_id=c.id AND m.sender_id<>? AND m.read_at IS NULL) unread,
      lm.type last_type, lm.text last_text, lm.sender_id last_sender
    FROM chats c
    JOIN users o ON o.id = CASE WHEN c.buyer_id=? THEN c.farmer_id ELSE c.buyer_id END
    JOIN posts p ON p.id=c.post_id JOIN items i ON i.id=p.item_id
    LEFT JOIN messages lm ON lm.id=(SELECT MAX(id) FROM messages WHERE chat_id=c.id)
    WHERE c.buyer_id=? OR (c.farmer_id=? AND EXISTS (SELECT 1 FROM messages WHERE chat_id=c.id))
    ORDER BY c.last_message_at DESC LIMIT 200`).all(user.id, user.id, user.id, user.id) as any[];
  return rows.map(r => ({
    id: r.id, postId: r.post_id, lastMessageAt: r.last_message_at, unread: r.unread,
    other: { id: r.other_id, name: r.other_name, village: r.other_village, district: r.other_district, verified: !!r.other_verified },
    post: { item: { en: r.item_en, kn: r.item_kn, emoji: r.item_emoji }, status: r.post_status, price: r.price, unit: r.unit, photo: r.photo ? fileUrl(r.photo) : null },
    last: r.last_type ? { type: r.last_type, text: r.last_text, mine: r.last_sender === user.id } : null,
  }));
}
