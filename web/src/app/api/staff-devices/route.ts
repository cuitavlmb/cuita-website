import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";
import { getSession } from "@/lib/auth";
import { staffPushKey } from "@/lib/staffNotify";
import { deviceInfoOf } from "@/lib/deviceInfo";

// A super admin / accountant phone registers its push token so reminder alerts reach it with the app closed.
// Stored in device_tokens under the shared key STAFF_PUSH_KEY (parents use their phone number). Access: src/lib/policy.ts.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json().catch(() => ({}));
    const token = String(b.token ?? "").trim();
    if (token.length < 20 || token.length > 4096) return NextResponse.json({ error: "A valid push token is required." }, { status: 400 });
    const platform = String(b.platform ?? "android").slice(0, 20);
    const s = await getSession(req);
    // the phone is registered under the person who is logged in, so a push reaches only him
    const key = staffPushKey(s);
    const { sdk, model } = deviceInfoOf(b);
    await pool.query(
      `INSERT INTO device_tokens (token, phone, platform, sdk, model) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (token) DO UPDATE SET phone = EXCLUDED.phone, platform = EXCLUDED.platform, sdk = EXCLUDED.sdk, model = EXCLUDED.model, last_seen = CURRENT_TIMESTAMP`,
      [token, key, platform, sdk, model]);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return dbError(e);
  }
}

// GET ?token= : is this phone registered for the logged-in person's notifications? (the app's Notifications check)
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const token = new URL(req.url).searchParams.get("token") ?? "";
    const row = (await pool.query(`SELECT 1 FROM device_tokens WHERE token=$1 AND phone=$2`, [token, staffPushKey(await getSession(req))])).rows[0];
    return NextResponse.json({ registered: !!row });
  } catch (e: unknown) {
    return dbError(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json().catch(() => ({}));
    const token = String(b.token ?? "").trim();
    if (!token) return NextResponse.json({ error: "Token is required." }, { status: 400 });
    await pool.query(`DELETE FROM device_tokens WHERE token = $1 AND phone LIKE 'staff:%'`, [token]);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return dbError(e);
  }
}
