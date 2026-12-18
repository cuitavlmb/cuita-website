import { NextRequest, NextResponse } from "next/server";
import { checkSuperAdmin, startSession, superAdminName } from "@/lib/auth";
import { loginBlocked, loginFailed, loginOk } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = String(body.username ?? "");
    const password = String(body.password ?? "");
    const blocked = loginBlocked(req, username);
    if (blocked) return blocked;
    if (await checkSuperAdmin(username, password)) {
      loginOk(req, username);
      const name = await superAdminName();   // the phone app shows this name (without it the app falls back to "Super Admin")
      return startSession(NextResponse.json({ ok: true, name, username: name }), { role: "superadmin", sub: "superadmin", name }, req);
    }
    loginFailed(req, username);
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  } catch {
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
