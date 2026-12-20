import { NextRequest, NextResponse } from "next/server";
import { body, err, requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { notify } from "@/lib/push";

// Remove a bad post (status 'removed'; the farmer is told) or bring it back.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const id = Number((await params).id);
  const b = await body(req);
  const status = b.status === "removed" ? "removed" : b.status === "active" ? "active" : null;
  if (!status) return err(400, "status must be removed or active");
  const db = getDb();
  const p = db.prepare(`SELECT farmer_id FROM posts WHERE id=?`).get(id) as { farmer_id: number } | undefined;
  if (!p) return err(404, "Post not found.");
  db.prepare(`UPDATE posts SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(status, id);
  if (status === "removed") notify([p.farmer_id], { title: "ಜಾಹೀರಾತು ತೆಗೆಯಲಾಗಿದೆ / Post removed", body: String(b.reason || "Your post was removed by the admin because it broke the rules."), data: { type: "post", postId: String(id) } });
  return NextResponse.json({ ok: true });
}
