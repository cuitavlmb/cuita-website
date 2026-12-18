import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";

// Mark one notification (body {id}) or all of them (empty body) as read.
export async function POST(req: NextRequest) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const b = await req.json().catch(() => ({}));
    if (b.id != null) {
      await pool.query(`UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE id=$1 AND phone=$2 AND read_at IS NULL`, [Number(b.id), auth.value.phone]);
    } else {
      await pool.query(`UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE phone=$1 AND read_at IS NULL`, [auth.value.phone]);
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return serverError(e);
  }
}
