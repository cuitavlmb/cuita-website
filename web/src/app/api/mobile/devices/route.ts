import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";
import { runMigrations } from "@/lib/migrate";
import { deviceInfoOf } from "@/lib/deviceInfo";

// GET ?token= : is this phone registered for this parent's notifications? (the app's Notifications check)
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const token = new URL(req.url).searchParams.get("token") ?? "";
    const row = (await pool.query(`SELECT 1 FROM device_tokens WHERE token=$1 AND phone=$2`, [token, auth.value.phone])).rows[0];
    return NextResponse.json({ registered: !!row });
  } catch (e: any) {
    return serverError(e);
  }
}

// The phone tells the server its push token after login (and whenever Firebase changes it) so messages can reach it.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const b = await req.json().catch(() => ({}));
    const token = String(b.token ?? "").trim();
    if (token.length < 20 || token.length > 4096) return NextResponse.json({ error: "A valid device token is required" }, { status: 400 });
    // one phone belongs to one parent at a time: logging in as someone else moves the token
    const { sdk, model } = deviceInfoOf(b);
    await pool.query(
      `INSERT INTO device_tokens (token, phone, platform, sdk, model) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (token) DO UPDATE SET phone = excluded.phone, platform = excluded.platform, sdk = excluded.sdk, model = excluded.model, last_seen = CURRENT_TIMESTAMP`,
      [token, auth.value.phone, String(b.platform ?? "android").slice(0, 20), sdk, model],
    );
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return serverError(e);
  }
}

// Logging out: this phone stops receiving this parent's messages.
export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const b = await req.json().catch(() => ({}));
    const token = String(b.token ?? "").trim();
    if (!token) return NextResponse.json({ error: "token is required" }, { status: 400 });
    await pool.query(`DELETE FROM device_tokens WHERE token=$1 AND phone=$2`, [token, auth.value.phone]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return serverError(e);
  }
}
