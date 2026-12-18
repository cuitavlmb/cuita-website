import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { startSession } from "@/lib/auth";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const body = await req.json().catch(() => ({}));
    const username = String(body.username ?? "");
    const password = String(body.password ?? "");
    const blocked = loginBlocked(req, username);
    if (blocked) return blocked;
    if (!username || !password) return NextResponse.json({ error: "Username and password required" }, { status: 400 });
    const r = await pool.query(
      `SELECT username, password_hash, name, staff_id FROM admin_logins WHERE username=$1 AND is_active=true`,
      [username]
    );
    const row = r.rows[0];
    if (!row) { loginFailed(req, username); return NextResponse.json({ error: "Invalid credentials" }, { status: 401 }); }
    const ok = await bcrypt.compare(password, row.password_hash);
    if (!ok) { loginFailed(req, username); return NextResponse.json({ error: "Invalid credentials" }, { status: 401 }); }
    loginOk(req, username);
    return startSession(NextResponse.json({ ok: true, name: row.name, username: row.username, role: "accountant", staffDbId: row.staff_id }), { role: "accountant", sub: String(row.username), name: row.name, staffDbId: row.staff_id }, req);
  } catch (e: any) {
    return dbError(e);
  }
}
