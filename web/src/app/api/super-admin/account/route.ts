import { NextRequest, NextResponse } from "next/server";
import { currentUsername, superAdminName } from "@/lib/auth";
import { runMigrations } from "@/lib/migrate";

// The super admin's current login name and the name shown in the app.
export async function GET(_req: NextRequest) {
  await runMigrations();
  return NextResponse.json({ username: await currentUsername(), displayName: await superAdminName() });
}
