import { NextRequest, NextResponse } from "next/server";
import { body, err, requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { notify } from "@/lib/push";
import { districtKey, str, text } from "@/lib/validate";

// Send a message to all farmers / buyers / everyone (optionally one district): shows in the app's notifications + push.
export async function POST(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const title = str(b.title, 100), msg = text(b.body, 500);
  if (!title || !msg) return err(400, "Title and message are needed.");
  const role = b.role === "farmer" || b.role === "buyer" ? b.role : null;
  const district = b.district ? districtKey(b.district) : null;
  const ids = (getDb().prepare(`SELECT id FROM users WHERE blocked=0 AND (? IS NULL OR role=?) AND (? IS NULL OR district=?)`).all(role, role, district, district) as { id: number }[]).map(r => r.id);
  notify(ids, { title, body: msg, data: { type: "admin" } });
  return NextResponse.json({ sent: ids.length });
}
