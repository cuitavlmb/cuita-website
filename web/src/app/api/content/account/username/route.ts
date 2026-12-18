import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { requireSession, revokeSessions, startSession } from "@/lib/auth";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// Content manager: Change Username (new username + current password), same rules as the super admin's screen.
// The username is the login id (content_logins primary key and the session's sub), so the row is re-keyed,
// every login under the old name ends, and this browser gets a fresh login under the new name.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["content"]);
    if (!auth.ok) return auth.response;
    const blocked = loginBlocked(req, "account-change");
    if (blocked) return blocked;
    const s = auth.session;
    const old = s.sub;

    const b = await req.json().catch(() => ({}));
    const newUsername = String(b.newUsername ?? "").trim();
    const currentPassword = String(b.currentPassword ?? "");
    if (!newUsername) return bad("Enter the new username.");
    if (!currentPassword) return bad("Enter your current password.");
    if (newUsername.length > 20) return bad("The username can have at most 20 characters.");
    if (newUsername.length < 3) return bad("The username needs at least 3 characters.");
    if (!/^[\p{L}\p{M}\p{N}._-]+$/u.test(newUsername)) return bad("Use only letters, numbers, dot, underscore or hyphen (no spaces).");

    const row = (await pool.query(`SELECT password_hash FROM content_logins WHERE username=$1 AND is_active=1`, [old])).rows[0] as { password_hash: string } | undefined;
    if (!row) return bad("Login not found.", 404);
    if (!(await bcrypt.compare(currentPassword, row.password_hash))) {
      loginFailed(req, "account-change");
      return bad("Current password is incorrect.");
    }
    if (newUsername.toLowerCase() === old.toLowerCase()) return bad("The new username must be different from the current one.");
    loginOk(req, "account-change");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const taken = await client.query(`SELECT 1 FROM content_logins WHERE lower(username)=lower($1) AND username<>$2`, [newUsername, old]);
      if (taken.rows.length) { await client.query("ROLLBACK"); return bad("That username is already taken."); }
      await client.query(`UPDATE content_logins SET username=$1 WHERE username=$2`, [newUsername, old]);
      await client.query("COMMIT");
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }

    await revokeSessions("content", old);                       // logins under the old name end
    const at = await revokeSessions("content", newUsername);    // and any stale token that once carried the new name
    const { iatMs: _old, ...keep } = s;
    return startSession(NextResponse.json({ ok: true, username: newUsername }), { ...keep, sub: newUsername }, req, at + 1);
  } catch (e) {
    return dbError(e);
  }
}
