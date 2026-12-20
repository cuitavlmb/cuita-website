import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { marketsWithCounts } from "@/lib/catalogQueries";

export async function GET(req: NextRequest) {
  const a = requireUser(req);
  if (!a.ok) return a.response;
  return NextResponse.json({ markets: marketsWithCounts() });
}
