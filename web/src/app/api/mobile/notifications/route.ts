import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { requireParent } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";

// The bell list: this parent's latest 50 notifications and how many are unread.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireParent(req);
    if (!auth.ok) return auth.response;
    const { phone } = auth.value;
    const r = await pool.query(
      `SELECT id, type, title, body, student_id, created_at, read_at FROM notifications
       WHERE phone=$1 ORDER BY created_at DESC, id DESC LIMIT 50`,
      [phone],
    );
    const unread = await pool.query(`SELECT COUNT(*) AS n FROM notifications WHERE phone=$1 AND read_at IS NULL`, [phone]);
    return NextResponse.json({
      unreadCount: Number((unread.rows[0] as any)?.n) || 0,
      notifications: (r.rows as any[]).map(n => ({
        id: Number(n.id), type: n.type, title: n.title, body: n.body,
        studentId: n.student_id == null ? null : Number(n.student_id),
        createdAt: n.created_at, read: n.read_at != null,
      })),
    });
  } catch (e: any) {
    return serverError(e);
  }
}
