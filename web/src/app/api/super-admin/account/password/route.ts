import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireSession, revokeSessions, startSession, saveAccount, superAdminName, verifyCurrentPassword } from "@/lib/auth";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";

const bad = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

// Change Password: current password + new password.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["superadmin"]);
    if (!auth.ok) return auth.response;
    const blocked = loginBlocked(req, "account-change");
    if (blocked) return blocked;

    const b = await req.json().catch(() => ({}));
    const currentPassword = String(b.currentPassword ?? "");
    const newPassword = String(b.newPassword ?? "");
    if (!currentPassword) return bad("Enter your current password.");
    if (!newPassword) return bad("Enter the new password.");
    if (newPassword.length < 8) return bad("The new password needs at least 8 characters.");
    if (newPassword.length > 100) return bad("The new password is too long.");

    if (!(await verifyCurrentPassword(currentPassword))) {
      loginFailed(req, "account-change");
      return bad("Current password is incorrect.");
    }
    if (newPassword === currentPassword) return bad("The new password must be different from the current one.");
    loginOk(req, "account-change");

    await saveAccount({ passwordHash: await bcrypt.hash(newPassword, 10) });
    const at = await revokeSessions("superadmin", "superadmin");
    return startSession(NextResponse.json({ ok: true }), { role: "superadmin", sub: "superadmin", name: await superAdminName() }, req, at + 1);
  } catch (e) {
    return dbError(e);
  }
}
