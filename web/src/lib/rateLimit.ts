import { NextRequest, NextResponse } from "next/server";

// Login throttling: after MAX_FAILS wrong attempts for the same IP+username within WINDOW, answer 429 until it expires.
// Held in memory (one server process), which is enough to stop password guessing against a single `next start`.
const MAX_FAILS = Number(process.env.LOGIN_MAX_FAILS || 8);
const WINDOW_MS = 15 * 60 * 1000;
const g = globalThis as typeof globalThis & { _loginFails?: Map<string, { n: number; first: number }> };
const fails = (g._loginFails ??= new Map());

export function clientIp(req: NextRequest): string {
  return (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}
const keyOf = (req: NextRequest, username: string) => `${clientIp(req)}|${String(username || "").toLowerCase().slice(0, 64)}`;

export function loginBlocked(req: NextRequest, username: string): NextResponse | null {
  const k = keyOf(req, username);
  const e = fails.get(k);
  if (!e) return null;
  if (Date.now() - e.first > WINDOW_MS) { fails.delete(k); return null; }
  if (e.n >= MAX_FAILS) {
    const mins = Math.ceil((WINDOW_MS - (Date.now() - e.first)) / 60000);
    return NextResponse.json({ error: `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.` }, { status: 429, headers: { "Retry-After": String(mins * 60) } });
  }
  return null;
}
export function loginFailed(req: NextRequest, username: string) {
  const k = keyOf(req, username);
  const e = fails.get(k);
  if (!e || Date.now() - e.first > WINDOW_MS) fails.set(k, { n: 1, first: Date.now() });
  else e.n++;
  if (fails.size > 5000) for (const [key, v] of fails) if (Date.now() - v.first > WINDOW_MS) fails.delete(key);
}
export function loginOk(req: NextRequest, username: string) { fails.delete(keyOf(req, username)); }
export function resetLoginThrottle() { fails.clear(); }
