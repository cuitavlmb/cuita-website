import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";
import { runMigrations } from "@/lib/migrate";
import { sendPushToPhones, pushConfigured } from "@/lib/push";

// The app's Notifications check, "Send a test notification": one push to this parent's own registered phones only.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const phones = Number(((await pool.query(`SELECT COUNT(*) AS n FROM device_tokens WHERE phone=$1`, [auth.value.phone])).rows[0] as any)?.n) || 0;
    if (phones === 0) return NextResponse.json({ error: "This phone is not registered for notifications yet. Open the app again, then try once more." }, { status: 409 });
    if (!pushConfigured()) return NextResponse.json({ error: "Notifications are not set up on the school server." }, { status: 503 });
    await sendPushToPhones([auth.value.phone], { title: "Test notification", body: "Notifications from the school reach this phone.", data: { type: "test" } });
    return NextResponse.json({ ok: true, phones });
  } catch (e: any) {
    return serverError(e);
  }
}
