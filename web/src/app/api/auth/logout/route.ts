import { NextRequest, NextResponse } from "next/server";
import { deleteSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  const token = (await req.json().catch(() => ({})))?.deviceToken;
  if (typeof token === "string") getDb().prepare(`DELETE FROM device_tokens WHERE token=?`).run(token);
  deleteSession(req);
  return NextResponse.json({ ok: true });
}
