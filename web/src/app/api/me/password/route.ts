import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { body, dropUserSessions, err, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

// Change password (or set one for a Google account so it can also log in with phone + password).
export async function POST(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  const b = await body(req);
  const db = getDb();
  const row = db.prepare(`SELECT password_hash FROM users WHERE id=?`).get(a.value.id) as { password_hash: string | null };
  if (row.password_hash && !bcrypt.compareSync(String(b.oldPassword ?? ""), row.password_hash)) return err(400, "Old password is wrong.", "old_password");
  const np = String(b.newPassword ?? "");
  if (np.length < 4) return err(400, "Password must have at least 4 characters.", "password");
  db.prepare(`UPDATE users SET password_hash=? WHERE id=?`).run(bcrypt.hashSync(np, 10), a.value.id);
  dropUserSessions(a.value.id, req);
  return NextResponse.json({ ok: true });
}
