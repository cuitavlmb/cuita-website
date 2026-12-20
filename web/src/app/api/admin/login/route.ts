import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ADMIN_COOKIE, body, createSession, err } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  const b = await body(req);
  const username = String(b.username ?? "").trim().toLowerCase();
  const blocked = loginBlocked(req, "admin:" + username);
  if (blocked) return blocked;
  const a = getDb().prepare(`SELECT id,password_hash FROM admins WHERE username=?`).get(username) as { id: number; password_hash: string } | undefined;
  if (!a || !bcrypt.compareSync(String(b.password ?? ""), a.password_hash)) { loginFailed(req, "admin:" + username); return err(401, "Wrong username or password."); }
  loginOk(req, "admin:" + username);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, createSession({ adminId: a.id }), { httpOnly: true, sameSite: "strict", secure: req.nextUrl.protocol === "https:", path: "/", maxAge: 12 * 3600 });
  return res;
}
