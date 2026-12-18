import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";

// Clear one notification (body {id}) or all of this parent's notifications (empty body). Only the caller's own rows.
export async function POST(req: NextRequest) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const b = await req.json().catch(() => ({}));
    if (b.id != null) {
      await pool.query(`DELETE FROM notifications WHERE id=$1 AND phone=$2`, [Number(b.id), auth.value.phone]);
    } else {
      await pool.query(`DELETE FROM notifications WHERE phone=$1`, [auth.value.phone]);
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return serverError(e);
  }
}
