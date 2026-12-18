import { SignJWT, jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "./db";

// Server-side login for the web portals. Login routes call startSession(), which sets a signed JWT in an
// httpOnly cookie; src/proxy.ts then refuses every /api request without a valid cookie and checks the role
// against src/lib/policy.ts. The browser sends the cookie by itself on every same-origin fetch, so the UI code
// does not handle tokens at all and page scripts can never read it.

export type Role = "superadmin" | "accountant" | "teacher" | "parent" | "content";

export interface Session {
  role: Role;
  sub: string;            // login id: "superadmin", staff id, teacher db id, parent phone, content username
  name: string;
  teacherDbId?: number;   // teacher
  teacherId?: string;     // teacher (T-0001 style)
  staffDbId?: number;     // accountant
  phone?: string;         // parent
  iatMs: number;          // issue time in ms; tokens issued before a password change/reset are rejected
}

export const COOKIE = "sid";                       // the old single cookie (still accepted, never issued)
const ROLES: Role[] = ["superadmin", "accountant", "teacher", "parent", "content"];
export const roleCookie = (r: Role) => `sid_${r}`;   // one login cookie per portal, so two portals can be open in one browser

// Which portal a request comes from: the page that made the call (its Referer path).
const PORTAL_PREFIX: [string, Role][] = [["/super-admin", "superadmin"], ["/admin", "accountant"], ["/teacher", "teacher"], ["/parent", "parent"], ["/content", "content"]];
export function portalOf(req: NextRequest): Role | null {
  const ref = req.headers.get("referer");
  if (!ref) return null;
  let p = "";
  try { p = new URL(ref).pathname; } catch { return null; }
  for (const [prefix, role] of PORTAL_PREFIX) if (p === prefix || p.startsWith(prefix + "/") || p.startsWith(prefix + "-")) return role;
  return null;
}

// The login token this request should be judged by.
export function tokenFor(req: NextRequest): string | undefined {
  const portal = portalOf(req);
  if (portal) return req.cookies.get(roleCookie(portal))?.value || req.cookies.get(COOKIE)?.value;
  const legacy = req.cookies.get(COOKIE)?.value;
  if (legacy) return legacy;
  const present = ROLES.map(r => req.cookies.get(roleCookie(r))?.value).filter(Boolean) as string[];
  return present.length === 1 ? present[0] : undefined;
}
const MAX_AGE_SEC = 8 * 60 * 60;
// The phone app (staff) stays logged in until the person logs out or the password is reset/changed
// (revokeSessions below kills the token whatever its expiry). Browsers keep the 8 hour limit.
export const APP_MAX_AGE_SEC = 5 * 365 * 24 * 60 * 60;

// True for the Flutter app: it sends X-Client: app (newer builds) or Dart's default User-Agent (every build).
export function isApp(req?: NextRequest): boolean {
  if (!req) return false;
  if (req.headers.get("x-client")?.toLowerCase() === "app") return true;
  return /^Dart\//.test(req.headers.get("user-agent") || "");
}

function secretKey(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 16) return new TextEncoder().encode(s);
  // Fail closed on a server that was deployed without a secret; allow a fixed dev key only for `next dev`.
  if (process.env.NODE_ENV === "development") return new TextEncoder().encode("dev-only-insecure-secret-do-not-use");
  throw new Error("AUTH_SECRET is not set (needs at least 16 characters). Set it in the server environment.");
}

export async function signSession(s: Omit<Session, "iatMs"> & { iatMs?: number }, ttlSec: number = MAX_AGE_SEC): Promise<string> {
  const payload = { ...s, iatMs: s.iatMs ?? Date.now() } as unknown as Record<string, unknown>;
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${ttlSec}s`).sign(secretKey());
}

export async function verifyToken(token: string | undefined | null): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (typeof payload.role !== "string" || typeof payload.sub !== "string" || typeof payload.iatMs !== "number") return null;
    return payload as unknown as Session;
  } catch { return null; }
}

// ---- revocation: a password change or reset invalidates every older token of that user --------------------
let tableReady = false;
async function ensureTable() {
  if (tableReady) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS auth_revocations (role TEXT NOT NULL, sub TEXT NOT NULL, revoked_at INTEGER NOT NULL, PRIMARY KEY (role, sub))`);
  tableReady = true;
}
export async function revokeSessions(role: Role, sub: string): Promise<number> {
  await ensureTable();
  const at = Date.now();
  await pool.query(
    `INSERT INTO auth_revocations (role, sub, revoked_at) VALUES ($1,$2,$3) ON CONFLICT (role, sub) DO UPDATE SET revoked_at = excluded.revoked_at`,
    [role, sub, at],
  );
  return at;
}
export async function isRevoked(s: Session): Promise<boolean> {
  let at = 0;
  try {
    await ensureTable();
    const r = await pool.query(`SELECT revoked_at FROM auth_revocations WHERE role=$1 AND sub=$2`, [s.role, s.sub]);
    at = r.rows[0] ? Number(r.rows[0].revoked_at) : 0;
  } catch { at = 0; }
  return s.iatMs <= at;
}
export function forgetRevocationCache() { /* nothing cached any more */ }

// ---- cookie helpers -----------------------------------------------------------------------------------------
function secureCookies(req?: NextRequest) {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  const proto = req?.headers.get("x-forwarded-proto") || req?.nextUrl?.protocol?.replace(":", "");
  return proto === "https";
}
export async function startSession(res: NextResponse, s: Omit<Session, "iatMs">, req?: NextRequest, iatMs?: number) {
  const ttl = isApp(req) && s.role !== "parent" ? APP_MAX_AGE_SEC : MAX_AGE_SEC;   // app staff: until logout / password reset
  const token = await signSession({ ...s, iatMs }, ttl);
  res.cookies.set(roleCookie(s.role), token, { httpOnly: true, sameSite: "lax", secure: secureCookies(req), path: "/", maxAge: ttl });
  res.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });   // drop an old single cookie
  return res;
}
// Logs out the portal the request came from (all of them when that is unknown).
export function endSession(res: NextResponse, req?: NextRequest) {
  const portal = req ? portalOf(req) : null;
  const names = portal ? [roleCookie(portal)] : [COOKIE, ...ROLES.map(roleCookie)];
  for (const n of names) res.cookies.set(n, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}

export async function getSession(req: NextRequest): Promise<Session | null> {
  const s = await verifyToken(tokenFor(req));
  if (!s) return null;
  return (await isRevoked(s)) ? null : s;
}

// For route handlers that need the caller's identity (the proxy has already checked login + role).
export async function requireSession(req: NextRequest, roles?: Role[]): Promise<{ ok: true; session: Session } | { ok: false; response: NextResponse }> {
  const s = await getSession(req);
  if (!s) return { ok: false, response: NextResponse.json({ error: "Please log in." }, { status: 401 }) };
  if (roles && !roles.includes(s.role)) return { ok: false, response: NextResponse.json({ error: "Not allowed." }, { status: 403 }) };
  return { ok: true, session: s };
}

// ---- super admin account ----------------------------------------------------------------------------------------
// Start: the server environment (SUPERADMIN_USER, SUPERADMIN_HASH_B64; make them with `npm run make-admin-hash`), never
// source code. Once the super admin changes the username or password on the "Change Username/Password" screen, the
// new values are kept in the database table superadmin_account and that row is used from then on.
interface AccountRow { username: string; password_hash: string }
let accountTableReady = false;
async function ensureAccountTable() {
  if (accountTableReady) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS superadmin_account (id INTEGER PRIMARY KEY CHECK (id = 1), username TEXT NOT NULL, password_hash TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  accountTableReady = true;
}
export async function getAccountRow(): Promise<AccountRow | null> {
  try {
    await ensureAccountTable();
    return ((await pool.query(`SELECT username, password_hash FROM superadmin_account WHERE id = 1`)).rows[0] as AccountRow) ?? null;
  } catch { return null; }
}
function envUsername() { return process.env.SUPERADMIN_USER || "superadmin"; }
function envHash(): string | null {
  const b64 = process.env.SUPERADMIN_HASH_B64;
  return b64 ? Buffer.from(b64, "base64").toString("utf8") : (process.env.SUPERADMIN_HASH || null);
}
/** The login name the super admin uses now. */
export async function currentUsername(): Promise<string> { return (await getAccountRow())?.username ?? envUsername(); }
/** The name shown in the app: "Super Admin" until the username has been changed, then the username itself. */
export async function superAdminName(): Promise<string> { return (await getAccountRow())?.username ?? "Super Admin"; }
export async function verifyCurrentPassword(password: string): Promise<boolean> {
  const row = await getAccountRow();
  const hash = row?.password_hash ?? envHash();
  return !!hash && (await bcrypt.compare(password, hash));
}
/** Save a new username and/or a new password hash (the other part is kept as it is now). */
export async function saveAccount(change: { username?: string; passwordHash?: string }): Promise<void> {
  await ensureAccountTable();
  const row = await getAccountRow();
  const username = change.username ?? row?.username ?? envUsername();
  const hash = change.passwordHash ?? row?.password_hash ?? envHash();
  if (!hash) throw new Error("No super admin password is configured");
  await pool.query(
    `INSERT INTO superadmin_account (id, username, password_hash, updated_at) VALUES (1, $1, $2, CURRENT_TIMESTAMP)
     ON CONFLICT (id) DO UPDATE SET username = excluded.username, password_hash = excluded.password_hash, updated_at = CURRENT_TIMESTAMP`,
    [username, hash],
  );
}
export async function checkSuperAdmin(username: string, password: string): Promise<boolean> {
  const row = await getAccountRow();
  if (row) return username === row.username && (await bcrypt.compare(password, row.password_hash));
  const user = envUsername();
  // SUPERADMIN_HASH_B64 is the bcrypt hash encoded as base64 (safe in .env files); SUPERADMIN_HASH is the plain hash (process environment only).
  const b64 = process.env.SUPERADMIN_HASH_B64;
  const hash = b64 ? Buffer.from(b64, "base64").toString("utf8") : process.env.SUPERADMIN_HASH;
  if (!hash) return false;   // not configured -> nobody can log in as super admin
  const okUser = username === user;
  const okPass = await bcrypt.compare(password, hash);
  return okUser && okPass;
}
