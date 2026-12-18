import { NextRequest, NextResponse } from "next/server";
import { subjectGradeOf, overallGradeOf, subjectGradeForMarks } from "@/config/school.config";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { academicYear, classInfos, loadClassStudents, pdfResponse, teacherForbidden } from "@/lib/pdfData";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const numericGrade = (p: number) => overallGradeOf(p);
const subjectGrade = (p: number) => subjectGradeOf(p);

// GET ?timetableId=&classId=&section=&count=3|5|10|all -> the Results tab's "Download PDF" (one progress report page per student)
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const q = req.nextUrl.searchParams;
    const classId = q.get("classId") ?? "", section = q.get("section") ?? "";
    const blocked = await teacherForbidden(req, [classId]);
    if (blocked) return blocked;
    const tt = (await pool.query(`SELECT * FROM exam_timetables WHERE id=$1`, [q.get("timetableId")])).rows[0] as any;
    if (!tt) return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    const [year, classes, students, inst] = await Promise.all([
      academicYear(), classInfos(), loadClassStudents(classId, section),
      pool.query(`SELECT value FROM system_settings WHERE key='institution_name'`),
    ]);
    const institutionName = (inst.rows[0] as any)?.value || "School";
    const marksRows = (await pool.query(`
      SELECT sem.student_id, sm.subject, sm.max_marks, sm.obtained_marks, sm.grade, COALESCE(sm.is_absent, 0) AS is_absent
      FROM student_exam_marks sem JOIN subject_marks sm ON sm.exam_mark_id = sem.id
      WHERE sem.exam_type=$1 AND sem.class_id=$2 AND sem.section=$3 AND sem.academic_year=$4
      ORDER BY sm.subject`, [tt.exam_name, classId, section, year])).rows as any[];
    const entries = students.map(student => {
      const subs = marksRows.filter(m => String(m.student_id) === String(student.id)).map(m => ({
        subject: m.subject, maxMarks: Number(m.max_marks) || 0, obtainedMarks: Number(m.obtained_marks) || 0, grade: m.grade as string | null, isGradeSubject: m.grade != null, absent: Number(m.is_absent) === 1,
      }));
      if (subs.length === 0) return null;
      const nums = subs.filter(s => !s.isGradeSubject);
      const total = nums.reduce((a, s) => a + s.obtainedMarks, 0), max = nums.reduce((a, s) => a + s.maxMarks, 0);
      const pct = max > 0 ? (total / max) * 100 : 0;
      return { student, total, max, pct, grade: numericGrade(pct), subjects: subs };
    }).filter((x): x is NonNullable<typeof x> => x !== null).sort((a, b) => b.pct - a.pct);
    if (entries.length === 0) return NextResponse.json({ error: `No marks entered for ${tt.exam_name}` }, { status: 400 });
    const count = q.get("count");
    const rows = !count || count === "all" ? entries : entries.slice(0, Number(count) || entries.length);
    const className = classes.find(c => c.id === classId)?.name ?? classId;

    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const PW = 210, mg = 15, cW = PW - mg * 2;
    rows.forEach((entry, idx) => {
      if (idx > 0) doc.addPage();
      let y = mg;
      doc.setFillColor(15, 30, 61); doc.rect(mg, y, cW, 20, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(255, 255, 255);
      doc.text(institutionName, PW / 2, y + 8, { align: "center", maxWidth: cW - 6 });
      doc.setFontSize(8.5); doc.setFont("helvetica", "normal");
      doc.text("Student Progress Report", PW / 2, y + 14.5, { align: "center" });
      y += 24;
      doc.setFillColor(238, 244, 255); doc.rect(mg, y, cW, 26, "F");
      doc.setDrawColor(180, 200, 240); doc.setLineWidth(0.3); doc.rect(mg, y, cW, 26);
      doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(15, 30, 61);
      doc.text(entry.student.name, mg + 4, y + 8);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(55, 55, 80);
      doc.text(`Class ${className}  -  Section ${section}  -  Roll No: ${entry.student.rollNo || "-"}`, mg + 4, y + 15);
      doc.text(`Exam: ${tt.exam_name}  -  Academic Year: ${year}`, mg + 4, y + 22);
      const rank = entries.indexOf(entry) + 1;
      doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(180, 130, 0);
      doc.text(`#${rank}`, PW - mg - 5, y + 14, { align: "right" });
      doc.setFontSize(7); doc.setFont("helvetica", "normal"); doc.setTextColor(140, 100, 0);
      doc.text("RANK", PW - mg - 5, y + 21, { align: "right" });
      y += 30;
      const RH = 7.5;
      const cols = [
        { label: "Subject", x: mg }, { label: "Max Marks", x: mg + 66 }, { label: "Obtained", x: mg + 94 },
        { label: "Grade", x: mg + 122 }, { label: "Percent", x: mg + 146 },
      ];
      doc.setFillColor(25, 50, 100); doc.rect(mg, y, cW, RH, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(255, 255, 255);
      cols.forEach(c => doc.text(c.label, c.x + 2, y + 5.2));
      y += RH; doc.setTextColor(0, 0, 0);
      entry.subjects.forEach((sub, si) => {
        if (y + RH > 272) { doc.addPage(); y = mg; }
        if (si % 2 === 0) { doc.setFillColor(248, 250, 255); doc.rect(mg, y, cW, RH, "F"); }
        doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
        if (sub.isGradeSubject) {
          doc.setTextColor(0, 0, 0); doc.text(sub.subject, cols[0].x + 2, y + 5, { maxWidth: 62 });
          doc.setTextColor(120, 90, 180); doc.text("Grade Subject", cols[1].x + 2, y + 5);
          doc.setTextColor(0, 0, 0); doc.text("-", cols[2].x + 2, y + 5);
          doc.setFont("helvetica", "bold"); doc.setTextColor(100, 50, 180); doc.text(sub.grade || "-", cols[3].x + 2, y + 5);
          doc.setFont("helvetica", "normal"); doc.setTextColor(0, 0, 0); doc.text("-", cols[4].x + 2, y + 5);
        } else {
          const p2 = sub.maxMarks > 0 ? (sub.obtainedMarks / sub.maxMarks) * 100 : 0;
          doc.setTextColor(0, 0, 0); doc.text(sub.subject, cols[0].x + 2, y + 5, { maxWidth: 62 });
          doc.text(String(sub.maxMarks), cols[1].x + 2, y + 5);
          doc.setFont("helvetica", "bold"); doc.text(sub.absent ? "Ab" : String(sub.obtainedMarks), cols[2].x + 2, y + 5);   // absent: Ab, counted as 0
          doc.setFont("helvetica", "normal"); doc.text(sub.absent ? "-" : subjectGradeForMarks(sub.obtainedMarks, sub.maxMarks), cols[3].x + 2, y + 5);
          doc.text(`${p2.toFixed(0)}%`, cols[4].x + 2, y + 5);
        }
        y += RH;
      });
      y += 4;
      if (y + 22 > 285) { doc.addPage(); y = mg; }
      doc.setFillColor(215, 250, 230); doc.rect(mg, y, cW, 22, "F");
      doc.setDrawColor(80, 190, 120); doc.setLineWidth(0.4); doc.rect(mg, y, cW, 22);
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(20, 100, 50);
      doc.text(`Total: ${entry.total}/${entry.max}`, mg + 5, y + 9);
      doc.text(`Percentage: ${entry.pct.toFixed(1)}%`, mg + 58, y + 9);
      doc.text(`Grade: ${entry.grade}`, mg + 122, y + 9);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(70, 110, 70);
      doc.text(`Rank #${rank} of ${entries.length}  -  ${className} / Section ${section}`, mg + 5, y + 17);
    });
    return pdfResponse(doc.output("arraybuffer"), "results.pdf");
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
