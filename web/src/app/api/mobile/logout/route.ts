import { NextRequest, NextResponse } from "next/server";
import { deleteSession } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";

export async function POST(req: NextRequest) {
  try {
    await deleteSession(req);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return serverError(e);
  }
}
