import { NextResponse } from "next/server";
import { runMigrations } from "@/lib/migrate";
import { safeMessage } from "@/lib/dbErrors";
import { payMonth } from "@/lib/salary";
import { salaryRows } from "@/lib/salaryData";

export const dynamic = "force-dynamic";

// The salary table for LAST month (the previous calendar month, India time). Super admin only (src/lib/policy.ts).
// There is no month parameter on purpose: the screen always shows the previous month and moves on by itself.
export async function GET() {
  try {
    await runMigrations();
    const m = payMonth();
    const rows = await salaryRows(m);
    return NextResponse.json(
      { month: m.key, label: m.label, daysInMonth: m.days, rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e: unknown) {
    return NextResponse.json({ rows: [], error: safeMessage(e) }, { status: 500 });
  }
}
