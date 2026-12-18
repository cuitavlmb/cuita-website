import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";
import { getSession } from "@/lib/auth";
import { staffPushKey } from "@/lib/staffNotify";
import { sendPushToPhones, pushConfigured } from "@/lib/push";

// The staff app's Notifications check, "Send a test notification": one push to the logged-in person's own phones.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const key = staffPushKey(await getSession(req));
    const phones = Number(((await pool.query(`SELECT COUNT(*) AS n FROM device_tokens WHERE phone=$1`, [key])).rows[0] as any)?.n) || 0;
    if (phones === 0) return NextResponse.json({ error: "This phone is not registered for notifications yet. Open the app again, then try once more." }, { status: 409 });
    if (!pushConfigured()) return NextResponse.json({ error: "Notifications are not set up on the school server." }, { status: 503 });
    await sendPushToPhones([key], { title: "Test notification", body: "Notifications from the school reach this phone.", data: { type: "test" } });
    return NextResponse.json({ ok: true, phones });
  } catch (e: unknown) {
    return dbError(e);
  }
}
