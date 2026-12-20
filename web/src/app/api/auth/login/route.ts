import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { body, createSession, err, getUserById, normalizePhone } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  const b = await body(req);
  const phone = normalizePhone(b.phone);
  const key = phone || String(b.phone ?? "");
  const blocked = loginBlocked(req, key);
  if (blocked) return blocked;
  const row = phone ? getDb().prepare(`SELECT id,password_hash,blocked FROM users WHERE phone=?`).get(phone) as { id: number; password_hash: string | null; blocked: number } | undefined : undefined;
  if (!row || !row.password_hash || !bcrypt.compareSync(String(b.password ?? ""), row.password_hash)) {
    loginFailed(req, key);
    if (row && !row.password_hash) return err(401, "This account uses Google sign-in. Tap 'Continue with Google'.", "use_google");
    return err(401, "Wrong mobile number or password.", "bad_login");
  }
  if (row.blocked) return err(403, "This account is blocked. Please call the helpline.", "blocked");
  loginOk(req, key);
  return NextResponse.json({ token: createSession({ userId: row.id }), user: getUserById(row.id) });
}
