import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { adsFor } from "@/lib/ads";

// Ads tab: only ads the admin added (admin panel); farmers and buyers can only read them.
export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  return NextResponse.json({ ads: adsFor(a.value.role, a.value.district) });
}
