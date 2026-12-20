import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const a = requireAdmin(req);
  if (!a.ok) return a.response;
  const rows = getDb().prepare(`SELECT r.*, ru.name reporter_name, ru.phone reporter_phone, tu.name user_name, tu.phone user_phone,
      p.status post_status, i.name_en item_en, pf.name post_farmer, pf.id post_farmer_id
    FROM reports r JOIN users ru ON ru.id=r.reporter_id LEFT JOIN users tu ON tu.id=r.user_id
    LEFT JOIN posts p ON p.id=r.post_id LEFT JOIN items i ON i.id=p.item_id LEFT JOIN users pf ON pf.id=p.farmer_id
    ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.id DESC LIMIT 300`).all();
  return NextResponse.json({ reports: rows });
}
