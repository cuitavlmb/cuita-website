import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { requireSession } from "@/lib/auth";

// The logged-in content manager's login name and display name (the account comes from the login cookie).
export async function GET(req: NextRequest) {
  await runMigrations();
  const auth = await requireSession(req, ["content"]);
  if (!auth.ok) return auth.response;
  const r = await pool.query(`SELECT username, name FROM content_logins WHERE username=$1 AND is_active=1`, [auth.session.sub]);
  const row = r.rows[0] as { username: string; name: string } | undefined;
  if (!row) return NextResponse.json({ error: "Login not found" }, { status: 404 });
  return NextResponse.json({ username: row.username, displayName: row.name });
}
