import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { safeMessage } from "@/lib/dbErrors";
import { getTeacherAssignedClasses } from "@/lib/teacherScope";
import { upcomingExams } from "@/lib/upcomingExams";

export const dynamic = "force-dynamic";

// The logged-in teacher's Upcoming Exams: every exam of the classes they teach or are class teacher of, not completed.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireSession(req, ["teacher"]);
    if (!auth.ok) return auth.response;
    const classes = await getTeacherAssignedClasses(String(auth.session.teacherDbId));
    return NextResponse.json({ exams: await upcomingExams(classes) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return NextResponse.json({ exams: [], error: safeMessage(e) }, { status: 500 });
  }
}
