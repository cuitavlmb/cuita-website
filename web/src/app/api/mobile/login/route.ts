import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { getParentChildren } from "@/lib/parentScope";
import { createSession } from "@/lib/mobileAuth";
import { childSummary, serverError } from "@/lib/mobileData";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const body = await req.json().catch(() => ({}));
    const username = body.username, password = body.password;
    const blocked = loginBlocked(req, String(username ?? ""));
    if (blocked) return blocked;
    if (!username || !password) return NextResponse.json({ error: "Phone number and password required" }, { status: 400 });
    const r = await pool.query(
      `SELECT username, password_hash, name FROM parent_logins WHERE username = $1 AND is_active = true`,
      [String(username).trim()]
    );
    const row = r.rows[0];
    if (!row || !(await bcrypt.compare(String(password), row.password_hash))) {
      loginFailed(req, String(username));
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }
    loginOk(req, String(username));
    const children = await getParentChildren(row.username);
    if (children.length === 0) {
      return NextResponse.json({ error: "No active student is linked to this phone number. Please contact the school office." }, { status: 404 });
    }
    const token = await createSession(row.username);
    return NextResponse.json({
      token,
      parent: { name: row.name, phone: row.username },
      children: children.map(childSummary),
    });
  } catch (e: any) {
    return serverError(e);
  }
}
