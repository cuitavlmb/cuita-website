import { NextRequest, NextResponse } from "next/server";
import { academicYear, classInfos, loadClassStudents, reportCardFor, teacherForbidden } from "@/lib/pdfData";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET ?class=1&section=A -> the read-only columns of the Report Cards tab (Sem 1 %, Sem 2 %, Attendance, PE, Cursive)
export async function GET(req: NextRequest) {
  try {
    const classId = req.nextUrl.searchParams.get("class") ?? "";
    const section = req.nextUrl.searchParams.get("section") ?? "";
    const blocked = await teacherForbidden(req, [classId]);
    if (blocked) return blocked;
    const [year, classes, students] = await Promise.all([academicYear(), classInfos(), loadClassStudents(classId, section)]);
    const rows = [];
    for (const s of students) {
      const sem1 = await reportCardFor(s, "sem1", year, classes);
      const annual = await reportCardFor(s, "annual", year, classes);
      rows.push({
        studentId: s.id,
        sem1: sem1.semesters[0].summary[3].pct,
        sem2: annual.semesters[0].summary[3].pct,
        attendance: annual.attendance,
        pe: annual.partB[5].grade,
        cursive: annual.partB[6].grade,
        // true = from Marks Entry (shown only); false = chosen on the report card screen
        peFromMarks: !!annual.peFromMarks,
        cursiveFromMarks: !!annual.cursiveFromMarks,
      });
    }
    return NextResponse.json({ rows });
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
