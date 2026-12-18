import { NextRequest, NextResponse } from "next/server";
import { getSession, superAdminName } from "@/lib/auth";

// Who is logged in on this browser? Page guards ask this instead of trusting localStorage.
export async function GET(req: NextRequest) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  return NextResponse.json({ ok: true, role: s.role, name: s.role === "superadmin" ? await superAdminName() : s.name, sub: s.sub, teacherDbId: s.teacherDbId, teacherId: s.teacherId, staffDbId: s.staffDbId, phone: s.phone });
}
