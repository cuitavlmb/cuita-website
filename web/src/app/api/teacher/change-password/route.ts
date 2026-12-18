import { NextRequest, NextResponse } from "next/server";
import { RULES } from "@/config/school.config";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { requireSession, revokeSessions, startSession } from "@/lib/auth";

// The account is taken from the login cookie, never from the request body.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const s = auth.session;
    const id = s.teacherDbId;
    const body = await req.json().catch(() => ({}));
    const { currentPassword, newPassword } = body as { currentPassword?: string; newPassword?: string };
    if (!id || !currentPassword || !newPassword) {
      return NextResponse.json({ error: "Current and new password are required" }, { status: 400 });
    }
    if (String(newPassword).length < RULES.passwordMinLength.other) {
      return NextResponse.json({ error: `New password must be at least ${RULES.passwordMinLength.other} characters` }, { status: 400 });
    }

    const r = await pool.query(`SELECT password_hash FROM teacher_logins WHERE teacher_id=$1`, [id]);
    const row = r.rows[0] as { password_hash: string } | undefined;
    if (!row) return NextResponse.json({ error: "Login not found" }, { status: 404 });

    const ok = await bcrypt.compare(String(currentPassword), row.password_hash);
    if (!ok) return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    if (String(newPassword) === String(currentPassword)) {
      return NextResponse.json({ error: "New password must be different from the current one" }, { status: 400 });
    }

    const newHash = await bcrypt.hash(String(newPassword), 10);
    await pool.query(`UPDATE teacher_logins SET password_hash=$1 WHERE teacher_id=$2`, [newHash, id]);

    // every older login of this user stops working; this browser gets a fresh one
    const at = await revokeSessions(s.role, s.sub);
    const { iatMs: _old, ...keep } = s;
    return startSession(NextResponse.json({ ok: true }), keep, req, at + 1);
  } catch {
    return NextResponse.json({ error: "Failed to change password" }, { status: 500 });
  }
}
