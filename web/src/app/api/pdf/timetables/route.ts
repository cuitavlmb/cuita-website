import { NextRequest, NextResponse } from "next/server";
import { formatTime12 } from "@/lib/time12";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { pdfResponse } from "@/lib/pdfData";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const fmtDate = (d: string) => {
  if (!d) return "-";
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? d : dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
const fmtTime = (t: string) => formatTime12(t) || "-";

// GET ?examName=All|<name>&classId=All|<id> -> the same "Download PDF" of the Exam Timetables tab
export async function GET(req: NextRequest) {
  try {
    await runMigrations();
    const examName = req.nextUrl.searchParams.get("examName") || "All";
    const classId = req.nextUrl.searchParams.get("classId") || "All";
    const rows = await pool.query(`
      SELECT et.*,
        COALESCE(json_group_array(json_object('subject',ete.subject,'date',ete.date,'startTime',ete.start_time,'endTime',ete.end_time,'maxMarks',ete.max_marks) ORDER BY ete.date, ete.start_time) FILTER (WHERE ete.id IS NOT NULL), '[]') AS entries
      FROM exam_timetables et
      LEFT JOIN exam_timetable_entries ete ON ete.exam_timetable_id = et.id
      GROUP BY et.id
      ORDER BY et.start_date DESC`);
    const all = (rows.rows as any[]).map(r => ({ ...r, entries: r.entries ? JSON.parse(r.entries) : [] }));
    const list = all.filter(t => (examName === "All" || t.exam_name === examName) && (classId === "All" || String(t.class_num || "").split("-")[0] === classId));
    if (list.length === 0) return NextResponse.json({ error: "No exam timetables to download" }, { status: 400 });
    const inst = await pool.query(`SELECT value FROM system_settings WHERE key='institution_name'`);
    const institutionName = (inst.rows[0] as any)?.value || "School";

    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = 210, margin = 14, contentW = pageW - margin * 2;
    let y = margin;
    const newPage = () => { doc.addPage(); y = margin; };
    const checkY = (need: number) => { if (y + need > 282) newPage(); };

    list.forEach((tt, idx) => {
      if (idx > 0) newPage();
      doc.setFontSize(13); doc.setFont("helvetica", "bold");
      doc.text(institutionName, pageW / 2, y, { align: "center", maxWidth: contentW });
      y += 6; doc.setFontSize(10);
      doc.text("Exam Timetable", pageW / 2, y, { align: "center" });
      y += 7; doc.setFontSize(9); doc.setFont("helvetica", "normal");
      doc.text(`Exam: ${tt.exam_name}`, margin, y);
      doc.text(`Class: ${tt.class_num}`, margin + 90, y);
      y += 5;
      doc.text(`Period: ${fmtDate(tt.start_date)} - ${fmtDate(tt.end_date)}`, margin, y);
      doc.text(`Status: ${tt.is_completed ? "Completed" : "Upcoming"}`, margin + 90, y);
      y += 6; doc.setLineWidth(0.4); doc.line(margin, y, pageW - margin, y); y += 4;
      const cols = [
        { label: "Subject", x: margin }, { label: "Max Marks", x: margin + 68 }, { label: "Date", x: margin + 92 },
        { label: "Start", x: margin + 134 }, { label: "End", x: margin + 156 },
      ];
      const rowH = 7;
      doc.setFillColor(30, 40, 80); doc.rect(margin, y, contentW, rowH, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(255, 255, 255);
      cols.forEach(c => doc.text(c.label, c.x + 2, y + 5));
      doc.setTextColor(0, 0, 0); y += rowH;
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
      tt.entries.forEach((e: any, i: number) => {
        checkY(rowH);
        if (i % 2 === 1) { doc.setFillColor(245, 247, 255); doc.rect(margin, y, contentW, rowH, "F"); }
        doc.text(String(e.subject), cols[0].x + 2, y + 5, { maxWidth: 64 });
        doc.text(String(e.maxMarks ?? 100), cols[1].x + 2, y + 5);
        doc.text(fmtDate(e.date), cols[2].x + 2, y + 5);
        doc.text(fmtTime(e.startTime ?? ""), cols[3].x + 2, y + 5);
        doc.text(fmtTime(e.endTime ?? ""), cols[4].x + 2, y + 5);
        y += rowH;
      });
      doc.setLineWidth(0.4); doc.line(margin, y, pageW - margin, y);
    });
    return pdfResponse(doc.output("arraybuffer"), "timetables.pdf");
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
