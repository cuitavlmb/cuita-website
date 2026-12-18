import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { schoolDate } from "@/config/school.config";
import { serverEnv } from "@/lib/pdfEnvServer";
import { buildFeeReceiptDoc, formatStudentAddress, FeeReceiptItem } from "@/lib/feeReceiptPdf";
import { classInfos, loadStudent, pdfResponse } from "@/lib/pdfData";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Same order and labels as the Fee & Payment tab of the web student profile.
const FEES: { key: string; label: string; fb: string }[] = [
  { key: "applicationFee", label: "Application Fee", fb: "fb_application_fee" },
  { key: "admissionFee", label: "Admission Fee", fb: "fb_admission_fee" },
  { key: "tuitionFee", label: "Tuition Fee", fb: "fb_tuition_fee" },
  { key: "sportsFee", label: "Sports Fee", fb: "fb_sports_fee" },
  { key: "examinationFee", label: "Examination Fee", fb: "fb_examination_fee" },
  { key: "uniformFee", label: "Uniform Fee", fb: "fb_uniform_fee" },
  { key: "culturalActivitiesFee", label: "Cultural Activities", fb: "fb_cultural_activities_fee" },
  { key: "annualDayFee", label: "Annual Day", fb: "fb_annual_day_fee" },
  { key: "booksFee", label: "Books Fee", fb: "fb_books_fee" },
  { key: "developmentFee", label: "Development Fee", fb: "fb_development_fee" },
  { key: "vanFee", label: "Van Fee", fb: "fb_van_fee" },
  { key: "hostelFee", label: "Hostel Fee", fb: "fb_hostel_fee" },
  { key: "previousYearPending", label: "Prev Year Pending", fb: "fb_previous_year_pending" },
  { key: "otherFee", label: "Other Fee", fb: "fb_other" },
];

// GET ?studentId=<id>&type=paid|pending&heads=tuitionFee,vanFee -> the "Paid / Pending Fee Details" statement
export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams;
    const type = q.get("type") === "pending" ? "pending" : "paid";
    const wanted = new Set((q.get("heads") ?? "").split(",").filter(Boolean));
    const student = q.get("studentId") ? await loadStudent(q.get("studentId")!) : null;
    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });
    const [classes, cols] = await Promise.all([
      classInfos(),
      pool.query(`SELECT * FROM fee_collections WHERE student_id=$1`, [student.id]),
    ]);
    const f = student.fees as unknown as Record<string, number>;
    const items: FeeReceiptItem[] = [];
    let total = 0;
    for (const h of FEES) {
      if (!wanted.has(h.key)) continue;
      if (h.key === "hostelFee" && !student.hasHostel) continue;
      const paid = (cols.rows as any[]).reduce((a, c) => a + (Number(c[h.fb]) || 0), 0);
      if (type === "paid") {
        if (paid > 0) { items.push({ label: h.label, amount: paid }); total += paid; }
      } else {
        const netDue = (f[h.key] || 0) - (f[`${h.key}Discount`] || 0);
        const pending = Math.max(0, netDue - paid);
        if (pending > 0) { items.push({ label: h.label, amount: netDue, paid, pending }); total += pending; }
      }
    }
    if (items.length === 0) {
      return NextResponse.json({ error: type === "paid" ? "No paid fees found for selected items!" : "No pending fees found for selected items!" }, { status: 400 });
    }
    const { doc, fileName } = await buildFeeReceiptDoc({
      school: student.school, date: schoolDate(),
      studentName: student.name, class: classes.find(k => k.id === String(student.class))?.name ?? String(student.class), section: student.section,
      fatherName: student.fatherName, mobile: student.fatherPhone, address: formatStudentAddress(student),
      items, total,
      heading: type === "paid" ? "PAID FEE DETAILS" : "PENDING FEE DETAILS",
      ...(type === "pending" ? { tableColumns: 3 as const } : {}),
    }, serverEnv);
    return pdfResponse(doc.output("arraybuffer"), fileName);
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
