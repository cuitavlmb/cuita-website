import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, deleteSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  deleteSession(req);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}
