import { NextRequest, NextResponse } from "next/server";
import { serverEnv } from "@/lib/pdfEnvServer";
import { buildHallTicketDoc } from "@/lib/hallTicketPdf";
import { academicYear, academicScope, classInfos, loadClassStudents, loadStudent, loadTimetable, pdfResponse, teacherForbidden } from "@/lib/pdfData";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET ?timetableId=3&studentId=12          -> one admit card
// GET ?timetableId=3&class=1&section=A     -> all admit cards of the class in one PDF
export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams;
    const tt = q.get("timetableId") ? await loadTimetable(q.get("timetableId")!) : null;
    if (!tt) return NextResponse.json({ error: "Exam timetable not found" }, { status: 404 });
    const [year, classes] = await Promise.all([academicYear(), classInfos()]);

    let students;
    let classId: string;
    let section: string;
    if (q.get("studentId")) {
      const s = await loadStudent(q.get("studentId")!);
      if (!s) return NextResponse.json({ error: "Student not found" }, { status: 404 });
      ({ classId, section } = academicScope(s, classes));
      students = [s];
    } else if (q.get("class") && q.get("section")) {
      classId = q.get("class")!;
      section = q.get("section")!;
      students = await loadClassStudents(classId, section);
      if (students.length === 0) return NextResponse.json({ error: "No students in this class and section" }, { status: 404 });
    } else {
      return NextResponse.json({ error: "Give studentId, or class and section" }, { status: 400 });
    }
    const blocked = await teacherForbidden(req, [classId]);
    if (blocked) return blocked;

    const { doc, fileName } = await buildHallTicketDoc({
      students: students.map(s => ({ id: s.id, name: s.name, rollNo: s.rollNo, studentId: s.studentId, fatherName: s.fatherName, admissionNumber: s.admissionNumber })),
      timetable: { examName: tt.examName, entries: tt.entries.map(e => ({ ...e, startTime: e.startTime ?? "", endTime: e.endTime ?? "" })) },
      className: classes.find(c => c.id === classId)?.name ?? `Class ${classId}`,
      section,
      academicYear: year,
    }, serverEnv);
    return pdfResponse(doc.output("arraybuffer"), fileName);
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
