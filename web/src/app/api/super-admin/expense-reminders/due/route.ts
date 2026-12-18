import { NextResponse } from "next/server";
import { getDueReminders } from "@/lib/reminderScheduler";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";

// Reminders to show as a banner right now: unpaid, window started, time reached (overdue included).
export async function GET() {
  try {
    return NextResponse.json({ reminders: await getDueReminders() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ reminders: [], error: safeMessage(e) }, { status: 500 });
  }
}
