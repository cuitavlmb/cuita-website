import { NextRequest, NextResponse } from "next/server";
import { requireSession, revokeSessions, startSession, saveAccount, currentUsername, superAdminName, verifyCurrentPassword } from "@/lib/auth";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";
import { renameSuperAdminEverywhere } from "@/lib/accountRename";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// Change Username: new username + current password.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["superadmin"]);
    if (!auth.ok) return auth.response;
    const blocked = loginBlocked(req, "account-change");
    if (blocked) return blocked;

    const b = await req.json().catch(() => ({}));
    const newUsername = String(b.newUsername ?? "").trim();
    const currentPassword = String(b.currentPassword ?? "");
    if (!newUsername) return bad("Enter the new username.");
    if (!currentPassword) return bad("Enter your current password.");
    if (newUsername.length > 20) return bad("The username can have at most 20 characters.");
    if (newUsername.length < 3) return bad("The username needs at least 3 characters.");
    if (!/^[\p{L}\p{M}\p{N}._-]+$/u.test(newUsername)) return bad("Use only letters, numbers, dot, underscore or hyphen (no spaces).");

    if (!(await verifyCurrentPassword(currentPassword))) {
      loginFailed(req, "account-change");
      return bad("Current password is incorrect.");
    }
    const old = await currentUsername();
    if (newUsername.toLowerCase() === old.toLowerCase()) return bad("The new username must be different from the current one.");
    loginOk(req, "account-change");

    const previousName = await superAdminName();
    await saveAccount({ username: newUsername });
    await renameSuperAdminEverywhere(newUsername, ["Super Admin", previousName, old]);
    const at = await revokeSessions("superadmin", "superadmin");   // every older login ends; this browser gets a fresh one
    return startSession(NextResponse.json({ ok: true, username: newUsername }), { role: "superadmin", sub: "superadmin", name: newUsername }, req, at + 1);
  } catch (e) {
    return dbError(e);
  }
}
