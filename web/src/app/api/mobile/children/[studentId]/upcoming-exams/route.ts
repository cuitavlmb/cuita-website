import { NextRequest, NextResponse } from "next/server";
import { requireChild } from "@/lib/mobileAuth";
import { serverError } from "@/lib/mobileData";
import { childExamClasses, upcomingExams } from "@/lib/upcomingExams";

// The parent app's Upcoming Exams for one child (same list as the website).
export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    return NextResponse.json({ exams: await upcomingExams(childExamClasses(auth.value.child)) });
  } catch (e: any) {
    return serverError(e);
  }
}
