import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getDb } from "./db";

// Logins are random tokens; only their SHA-256 is stored, so a copy of the database cannot be used to log in.
// The phone app sends `Authorization: Bearer <token>`; the admin web panel keeps its token in an httpOnly cookie.

export const ADMIN_COOKIE = "fa_admin";
export type Role = "farmer" | "buyer";

export interface User {
  id: number; role: Role; name: string; phone: string | null; email: string | null;
  village: string | null; taluk: string | null; district: string | null;
  lat: number | null; lng: number | null; lang: string; verified: number; blocked: number;
  has_password: number; google_linked: number; created_at: string;
}

export const USER_COLS = `u.id,u.role,u.name,u.phone,u.email,u.village,u.taluk,u.district,u.lat,u.lng,u.lang,u.verified,u.blocked,
  (u.password_hash IS NOT NULL) AS has_password,(u.google_id IS NOT NULL) AS google_linked,u.created_at`;

const hash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export function createSession(who: { userId?: number; adminId?: number }): string {
  const token = crypto.randomBytes(32).toString("hex");
  getDb().prepare(`INSERT INTO sessions (token_hash,user_id,admin_id) VALUES (?,?,?)`).run(hash(token), who.userId ?? null, who.adminId ?? null);
  return token;
}

function bearer(req: NextRequest): string | null {
  const m = /^Bearer\s+([a-f0-9]{64})$/i.exec((req.headers.get("authorization") || "").trim());
  return m ? m[1] : null;
}

export function deleteSession(req: NextRequest) {
  const t = bearer(req) || req.cookies.get(ADMIN_COOKIE)?.value;
  if (t) getDb().prepare(`DELETE FROM sessions WHERE token_hash=?`).run(hash(t));
}

export function dropUserSessions(userId: number, keep?: NextRequest) {
  const k = keep ? bearer(keep) : null;
  getDb().prepare(`DELETE FROM sessions WHERE user_id=? AND token_hash<>?`).run(userId, k ? hash(k) : "");
}

export function err(status: number, message: string, code?: string) {
  return NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status });
}

type Auth<T> = { ok: true; value: T } | { ok: false; response: NextResponse };

export function getUserById(id: number): User | undefined {
  return getDb().prepare(`SELECT ${USER_COLS} FROM users u WHERE u.id=?`).get(id) as User | undefined;
}

/** The logged-in app user; optional role check. Blocked users are logged out. */
export function requireUser(req: NextRequest, role?: Role): Auth<User> {
  const t = bearer(req);
  if (!t) return { ok: false, response: err(401, "Please log in.", "login") };
  const db = getDb();
  const s = db.prepare(`SELECT user_id FROM sessions WHERE token_hash=? AND user_id IS NOT NULL`).get(hash(t)) as { user_id: number } | undefined;
  const user = s ? getUserById(s.user_id) : undefined;
  if (!user) return { ok: false, response: err(401, "Session expired. Please log in again.", "login") };
  if (user.blocked) return { ok: false, response: err(403, "This account is blocked. Please call the helpline.", "blocked") };
  db.prepare(`UPDATE sessions SET last_used_at=CURRENT_TIMESTAMP WHERE token_hash=?`).run(hash(t));
  if (role && user.role !== role) return { ok: false, response: err(403, role === "farmer" ? "Only farmers can do this." : "Only buyers can do this.", "role") };
  return { ok: true, value: user };
}

/** The logged-in admin (web panel cookie). Writes must come from our own site (CSRF). */
export function requireAdmin(req: NextRequest): Auth<{ id: number; username: string }> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (origin) {
      let same = false;
      try { same = new URL(origin).host === (req.headers.get("host") || req.nextUrl.host); } catch { /* bad origin */ }
      if (!same) return { ok: false, response: err(403, "Cross-site request blocked.") };
    }
  }
  const t = req.cookies.get(ADMIN_COOKIE)?.value;
  if (!t) return { ok: false, response: err(401, "Please log in.") };
  const a = getDb().prepare(`SELECT a.id,a.username FROM sessions s JOIN admins a ON a.id=s.admin_id WHERE s.token_hash=?`).get(hash(t)) as { id: number; username: string } | undefined;
  if (!a) return { ok: false, response: err(401, "Session expired. Please log in again.") };
  return { ok: true, value: a };
}

/** 10-digit Indian mobile number, or null. Accepts +91 / 0 prefixes and spaces. */
export function normalizePhone(v: unknown): string | null {
  const d = String(v ?? "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

// ---- Google Sign-In: verify the ID token the Android app gets from Google ----
const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
export interface GoogleProfile { sub: string; email?: string; name?: string }

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleProfile | null> {
  const audiences = (process.env.GOOGLE_CLIENT_IDS || "").split(",").map(s => s.trim()).filter(Boolean);
  if (!audiences.length) throw new Error("Google sign-in is not set up on the server (GOOGLE_CLIENT_IDS).");
  try {
    const { payload } = await jwtVerify(idToken, googleKeys, { issuer: ["https://accounts.google.com", "accounts.google.com"], audience: audiences });
    if (typeof payload.sub !== "string") return null;
    return { sub: payload.sub, email: payload.email as string | undefined, name: payload.name as string | undefined };
  } catch { return null; }
}

/** Read a JSON body; returns {} for a missing/bad body. */
export async function body(req: NextRequest): Promise<Record<string, any>> {
  try { const j = await req.json(); return j && typeof j === "object" ? j : {}; } catch { return {}; }
}
