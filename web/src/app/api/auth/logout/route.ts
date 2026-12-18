import { NextRequest, NextResponse } from "next/server";
import { endSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  return endSession(NextResponse.json({ ok: true }), req);
}
