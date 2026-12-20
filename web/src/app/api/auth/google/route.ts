import { NextRequest, NextResponse } from "next/server";
import { body, createSession, err, getUserById, verifyGoogleIdToken } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { str } from "@/lib/validate";

// "Continue with Google". An existing Google account logs in. A new one is created with the role the user picked
// on the first screen; it has no phone yet, so the app asks for it next (needsPhone) before anything else.
export async function POST(req: NextRequest) {
  const b = await body(req);
  let g;
  try { g = await verifyGoogleIdToken(String(b.idToken ?? "")); } catch (e) { return err(503, (e as Error).message); }
  if (!g) return err(401, "Google sign-in failed. Please try again.");
  const db = getDb();
  let row = db.prepare(`SELECT id,blocked FROM users WHERE google_id=?`).get(g.sub) as { id: number; blocked: number } | undefined;
  if (!row) {
    const role = b.role === "farmer" || b.role === "buyer" ? b.role : null;
    if (!role) return err(400, "Choose farmer or buyer first.", "role");
    const name = str(b.name, 80) || str(g.name, 80) || "Farmer";
    const info = db.prepare(`INSERT INTO users (role,name,google_id,email,lang) VALUES (?,?,?,?,?)`).run(role, name, g.sub, g.email ?? null, b.lang === "en" ? "en" : "kn");
    row = { id: Number(info.lastInsertRowid), blocked: 0 };
  }
  if (row.blocked) return err(403, "This account is blocked. Please call the helpline.", "blocked");
  const user = getUserById(row.id)!;
  return NextResponse.json({ token: createSession({ userId: row.id }), user, needsProfile: !user.phone || !user.district });
}
