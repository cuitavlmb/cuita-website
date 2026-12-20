import { NextRequest, NextResponse } from "next/server";
import { body, err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

// The app registers its Firebase push token after login.
export async function POST(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const token = String(b.token ?? "").trim();
  if (token.length < 20 || token.length > 4096) return err(400, "Bad token.");
  getDb().prepare(`INSERT INTO device_tokens (token,user_id,platform,updated_at) VALUES (?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id, platform=excluded.platform, updated_at=CURRENT_TIMESTAMP`).run(token, a.value.id, String(b.platform ?? "android").slice(0, 20));
  return NextResponse.json({ ok: true });
}
