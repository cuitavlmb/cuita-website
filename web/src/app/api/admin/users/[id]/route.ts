import { NextRequest, NextResponse } from "next/server";
import { body, err, getUserById, requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";

// Verify (✓) or block a user. Blocking logs them out everywhere and hides their posts.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  if (!getUserById(id)) return err(404, "User not found.");
  const b = await body(req);
  const db = getDb();
  if ("verified" in b) db.prepare(`UPDATE users SET verified=? WHERE id=?`).run(b.verified ? 1 : 0, id);
  if ("blocked" in b) {
    db.prepare(`UPDATE users SET blocked=? WHERE id=?`).run(b.blocked ? 1 : 0, id);
    if (b.blocked) { db.prepare(`DELETE FROM sessions WHERE user_id=?`).run(id); db.prepare(`DELETE FROM device_tokens WHERE user_id=?`).run(id); }
  }
  return NextResponse.json({ user: getUserById(id) });
}
