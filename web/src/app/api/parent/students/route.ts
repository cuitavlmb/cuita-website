import { safeMessage } from "@/lib/dbErrors";
import { requireSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { getParentChildren } from "@/lib/parentScope";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const auth = await requireSession(req, ["parent"]);
    if (!auth.ok) return auth.response;
    const phone = auth.session.phone as string;
    const studentId = searchParams.get("studentId");

    const children = await getParentChildren(phone);
    if (studentId) {
      const child = children.find((c: any) => String(c.id) === String(studentId));
      if (!child) return NextResponse.json({ error: "Not your child" }, { status: 403 });
      return NextResponse.json({ students: [child] });
    }
    return NextResponse.json({ students: children });
  } catch (e: any) {
    return NextResponse.json({ students: [], error: safeMessage(e) }, { status: 500 });
  }
}
