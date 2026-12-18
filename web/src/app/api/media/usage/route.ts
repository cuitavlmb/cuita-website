import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { storageUsage } from "@/lib/media";

export const dynamic = "force-dynamic";

// How much of the media space is used: everything (3 GB) and the gallery's Permanent Album (500 MB). Office only.
export async function GET(req: NextRequest) {
  const auth = await requireSession(req, ["superadmin", "accountant"]);
  if (!auth.ok) return auth.response;
  return NextResponse.json(await storageUsage(), { headers: { "Cache-Control": "no-store" } });
}
