import { NextRequest, NextResponse } from "next/server";
import { body, err, requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const r = getDb().prepare(`UPDATE reports SET status=? WHERE id=?`).run(b.status === "open" ? "open" : "closed", Number((await params).id));
  if (!r.changes) return err(404, "Report not found.");
  return NextResponse.json({ ok: true });
}
