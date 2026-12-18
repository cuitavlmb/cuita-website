import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { RULES } from "@/config/school.config";
import { requireSession, revokeSessions, startSession } from "@/lib/auth";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// Content manager: Change Password (current + new), same rules as the super admin's screen.
// The account is taken from the login cookie, never from the request body.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["content"]);
    if (!auth.ok) return auth.response;
    const blocked = loginBlocked(req, "account-change");
    if (blocked) return blocked;
    const s = auth.session;

    const b = await req.json().catch(() => ({}));
    const currentPassword = String(b.currentPassword ?? "");
    const newPassword = String(b.newPassword ?? "");
    if (!currentPassword) return bad("Enter your current password.");
    if (!newPassword) return bad("Enter the new password.");
    if (newPassword.length < 8) return bad("The new password needs at least 8 characters.");
    if (newPassword.length > 100) return bad("The new password can have at most 100 characters.");

    const row = (await pool.query(`SELECT password_hash FROM content_logins WHERE username=$1 AND is_active=1`, [s.sub])).rows[0] as { password_hash: string } | undefined;
    if (!row) return bad("Login not found.", 404);
    if (!(await bcrypt.compare(currentPassword, row.password_hash))) {
      loginFailed(req, "account-change");
      return bad("Current password is incorrect.");
    }
    if (newPassword === currentPassword) return bad("The new password must be different from the current one.");
    loginOk(req, "account-change");

    await pool.query(`UPDATE content_logins SET password_hash=$1 WHERE username=$2`, [await bcrypt.hash(newPassword, RULES.bcryptCost), s.sub]);
    // every older login of this account stops working; this browser gets a fresh one
    const at = await revokeSessions("content", s.sub);
    const { iatMs: _old, ...keep } = s;
    return startSession(NextResponse.json({ ok: true }), keep, req, at + 1);
  } catch (e) {
    return dbError(e);
  }
}
