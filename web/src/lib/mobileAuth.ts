import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import pool from "./db";
import { runMigrations } from "./migrate";
import { getParentChildren } from "./parentScope";

// Bearer-token auth for the parent mobile app (/api/mobile/*). Unlike the web
// parent portal, the phone is never taken from the request — it's resolved from
// a server-issued token stored in mobile_sessions.

// The parent app stays logged in until the parent logs out or the school resets / the parent changes the password
// (both delete the mobile_sessions rows), so the expiry is only a far-away safety net.
const SESSION_DAYS = 3650;

export async function createSession(phone: string): Promise<string> {
  await runMigrations();
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await pool.query(
    `INSERT INTO mobile_sessions (token, phone, expires_at) VALUES ($1,$2,$3)`,
    [token, phone, expires]
  );
  return token;
}

export function bearerToken(req: NextRequest): string | null {
  const h = req.headers.get("authorization") || "";
  const m = /^Bearer\s+([a-f0-9]{64})$/i.exec(h.trim());
  return m ? m[1] : null;
}

export async function deleteSession(req: NextRequest): Promise<void> {
  const token = bearerToken(req);
  if (token) await pool.query(`DELETE FROM mobile_sessions WHERE token=$1`, [token]);
}

type AuthResult<T> = { ok: true; value: T } | { ok: false; response: NextResponse };

const unauthorized = () => NextResponse.json({ error: "Session expired. Please log in again." }, { status: 401 });

export async function requireParent(req: NextRequest): Promise<AuthResult<{ phone: string }>> {
  await runMigrations();
  const token = bearerToken(req);
  if (!token) return { ok: false, response: unauthorized() };
  const r = await pool.query(
    `SELECT ms.phone, ms.expires_at FROM mobile_sessions ms
     JOIN parent_logins pl ON pl.username = ms.phone AND pl.is_active = true
     WHERE ms.token=$1`,
    [token]
  );
  const row = r.rows[0] as { phone: string; expires_at: string } | undefined;
  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    if (row) await pool.query(`DELETE FROM mobile_sessions WHERE token=$1`, [token]);
    return { ok: false, response: unauthorized() };
  }
  await pool.query(`UPDATE mobile_sessions SET last_used_at=CURRENT_TIMESTAMP WHERE token=$1`, [token]);
  return { ok: true, value: { phone: row.phone } };
}

// Resolves the parent and verifies studentId (students.id) is one of their children.
export async function requireChild(req: NextRequest, studentId: string): Promise<AuthResult<{ phone: string; child: any }>> {
  const auth = await requireParent(req);
  if (!auth.ok) return auth;
  const children = await getParentChildren(auth.value.phone);
  const child = children.find((c: any) => String(c.id) === String(studentId));
  if (!child) return { ok: false, response: NextResponse.json({ error: "Not your child" }, { status: 403 }) };
  return { ok: true, value: { phone: auth.value.phone, child } };
}

// After a password change/reset: every other app login of this parent is signed out (the current one, if any, stays).
export async function dropOtherSessions(phone: string, keepToken?: string | null): Promise<void> {
  if (keepToken) await pool.query(`DELETE FROM mobile_sessions WHERE phone=$1 AND token<>$2`, [phone, keepToken]);
  else await pool.query(`DELETE FROM mobile_sessions WHERE phone=$1`, [phone]);
}
