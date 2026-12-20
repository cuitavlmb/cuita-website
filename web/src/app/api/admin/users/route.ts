import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, USER_COLS } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const sp = req.nextUrl.searchParams;
  const q = `%${(sp.get("q") || "").trim().toLowerCase()}%`;
  const role = sp.get("role");
  const rows = getDb().prepare(`SELECT ${USER_COLS},
      (SELECT COUNT(*) FROM posts p WHERE p.farmer_id=u.id AND p.status='active') active_posts,
      (SELECT COUNT(*) FROM reports r WHERE r.user_id=u.id OR r.post_id IN (SELECT id FROM posts WHERE farmer_id=u.id)) reports
    FROM users u WHERE (lower(u.name) LIKE ? OR IFNULL(u.phone,'') LIKE ? OR lower(IFNULL(u.village,'')) LIKE ? OR lower(IFNULL(u.email,'')) LIKE ?) AND (? IS NULL OR u.role=?)
    ORDER BY u.id DESC LIMIT 500`).all(q, q, q, q, role || null, role || null);
  return NextResponse.json({ users: rows });
}
