import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { safeMessage } from "@/lib/dbErrors";
import { getParentChildren } from "@/lib/parentScope";
import { childExamClasses, upcomingExams } from "@/lib/upcomingExams";

export const dynamic = "force-dynamic";

// GET ?studentId= : the Upcoming Exams of one of the logged-in parent's children (never another family's child).
export async function GET(req: NextRequest) {
  try {
    const auth = await requireSession(req, ["parent"]);
    if (!auth.ok) return auth.response;
    const studentId = new URL(req.url).searchParams.get("studentId");
    if (!studentId) return NextResponse.json({ error: "studentId required" }, { status: 400 });
    const child = (await getParentChildren(String(auth.session.phone))).find((c: any) => String(c.id) === String(studentId));
    if (!child) return NextResponse.json({ error: "Not your child" }, { status: 403 });
    return NextResponse.json({ exams: await upcomingExams(childExamClasses(child)) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ exams: [], error: safeMessage(e) }, { status: 500 });
  }
}
