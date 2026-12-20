import { NextRequest, NextResponse } from "next/server";
import { err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const r = getDb().prepare(`DELETE FROM price_alerts WHERE id=? AND user_id=?`).run(Number((await params).id), a.value.id);
  if (!r.changes) return err(404, "Alert not found.");
  return NextResponse.json({ ok: true });
}
