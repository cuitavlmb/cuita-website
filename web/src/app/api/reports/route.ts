import { NextRequest, NextResponse } from "next/server";
import { body, err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { str } from "@/lib/validate";

// Report a post or a person (fake, wrong price, bad behaviour...). The admin sees reports in the panel.
export async function POST(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const reason = str(b.reason, 500);
  if (!reason) return err(400, "Please choose a reason.");
  const db = getDb();
  const postId = b.postId ? Number(b.postId) : null, userId = b.userId ? Number(b.userId) : null;
  if (!postId && !userId) return err(400, "Nothing to report.");
  if (postId && !db.prepare(`SELECT 1 FROM posts WHERE id=?`).get(postId)) return err(404, "Post not found.");
  if (userId && !db.prepare(`SELECT 1 FROM users WHERE id=?`).get(userId)) return err(404, "User not found.");
  db.prepare(`INSERT INTO reports (reporter_id,post_id,user_id,reason) VALUES (?,?,?,?)`).run(a.value.id, postId, userId, reason);
  return NextResponse.json({ ok: true }, { status: 201 });
}
