import { NextRequest, NextResponse } from "next/server";
import { serverEnv } from "@/lib/pdfEnvServer";
import { buildReportCardsDoc } from "@/lib/reportCardPdf";
import { academicYear, academicScope, classInfos, loadClassStudents, loadStudent, pdfResponse, reportCardFor, teacherForbidden } from "@/lib/pdfData";
import { safeMessage } from "@/lib/dbErrors";
import type { CardKind } from "@/lib/reportCardData";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET ?kind=sem1|sem2|annual&studentId=12      -> one report card
// GET ?kind=...&class=1&section=A              -> one PDF for the whole class, one page per student
export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams;
    const kind = q.get("kind") as CardKind;
    if (!["sem1", "sem2", "annual"].includes(kind)) return NextResponse.json({ error: "kind must be sem1, sem2 or annual" }, { status: 400 });
    const [year, classes] = await Promise.all([academicYear(), classInfos()]);

    let students;
    let label = "";
    if (q.get("studentId")) {
      const s = await loadStudent(q.get("studentId")!);
      if (!s) return NextResponse.json({ error: "Student not found" }, { status: 404 });
      const blocked = await teacherForbidden(req, [academicScope(s, classes).classId]);
      if (blocked) return blocked;
      students = [s];
    } else if (q.get("class") && q.get("section")) {
      const blocked = await teacherForbidden(req, [q.get("class")!]);
      if (blocked) return blocked;
      students = await loadClassStudents(q.get("class")!, q.get("section")!);
      if (students.length === 0) return NextResponse.json({ error: "No students in this class and section" }, { status: 404 });
      label = `${classes.find(c => c.id === q.get("class"))?.name ?? q.get("class")}_${q.get("section")}`;
    } else {
      return NextResponse.json({ error: "Give studentId, or class and section" }, { status: 400 });
    }

    const cards = [];
    for (const s of students) cards.push(await reportCardFor(s, kind, year, classes));
    const { doc, fileName } = await buildReportCardsDoc(cards, label, serverEnv, cards.length === 1 ? 0.92 : 0.9);
    return pdfResponse(doc.output("arraybuffer"), fileName);
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
