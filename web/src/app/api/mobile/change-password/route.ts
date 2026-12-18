import { NextRequest, NextResponse } from "next/server";
import { RULES } from "@/config/school.config";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { requireParent, bearerToken, dropOtherSessions } from "@/lib/mobileAuth";
import { revokeSessions } from "@/lib/auth";
import { serverError } from "@/lib/mobileData";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const { phone } = auth.value;
    const { currentPassword, newPassword } = await req.json();
    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: "Current and new password are required" }, { status: 400 });
    }
    if (String(newPassword).length < RULES.passwordMinLength.other) {
      return NextResponse.json({ error: `New password must be at least ${RULES.passwordMinLength.other} characters` }, { status: 400 });
    }
    const r = await pool.query(`SELECT password_hash FROM parent_logins WHERE username=$1`, [phone]);
    const row = r.rows[0] as { password_hash: string } | undefined;
    if (!row) return NextResponse.json({ error: "Login not found" }, { status: 404 });
    if (!(await bcrypt.compare(currentPassword, row.password_hash))) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }
    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query(`UPDATE parent_logins SET password_hash=$1 WHERE username=$2`, [newHash, phone]);
    await dropOtherSessions(phone, bearerToken(req));
    await revokeSessions("parent", phone);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return serverError(e);
  }
}
