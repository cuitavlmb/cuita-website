import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { serverEnv } from "@/lib/pdfEnvServer";
import { buildFeeReceiptDoc, formatStudentAddress } from "@/lib/feeReceiptPdf";
import { classInfos, loadStudent, pdfResponse } from "@/lib/pdfData";
import { safeMessage } from "@/lib/dbErrors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// What the payment was spent on: the same order and labels the web receipt uses.
const HEADS: [string, string][] = [
  ["fb_application_fee", "Application Fee"], ["fb_admission_fee", "Admission Fee"], ["fb_tuition_fee", "Tuition Fee"],
  ["fb_sports_fee", "Sports Fee"], ["fb_examination_fee", "Examination Fee"], ["fb_uniform_fee", "Uniform Fee"],
  ["fb_cultural_activities_fee", "Cultural Activities"], ["fb_annual_day_fee", "Annual Day"], ["fb_books_fee", "Books Fee"],
  ["fb_development_fee", "Development Fee"], ["fb_van_fee", "Van Fee"], ["fb_hostel_fee", "Hostel Fee"],
  ["fb_previous_year_pending", "Previous Yr Dues"], ["fb_other", "Other Fee"],
];

// GET ?receiptNo=RCP/1001/2025-26 -> the two-copy fee receipt of that payment
export async function GET(req: NextRequest) {
  try {
    const no = req.nextUrl.searchParams.get("receiptNo");
    const r = no ? await pool.query(`SELECT * FROM fee_collections WHERE receipt_no=$1`, [no]) : { rows: [] };
    const c = r.rows[0] as any;
    if (!c) return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    const [student, classes] = await Promise.all([loadStudent(c.student_id), classInfos()]);
    const items = HEADS.map(([col, label]) => ({ label, amount: Number(c[col]) || 0 })).filter(i => i.amount > 0);
    if (items.length === 0) items.push({ label: "Fee Payment", amount: Number(c.amount) || 0 });
    const { doc, fileName } = await buildFeeReceiptDoc({
      school: c.school, receiptNo: c.receipt_no, date: c.date,
      studentName: c.student_name, class: classes.find(k => k.id === String(c.class))?.name ?? String(c.class), section: c.section ?? "",
      fatherName: student?.fatherName ?? "", mobile: student?.fatherPhone ?? "",
      address: student ? formatStudentAddress(student) : "",
      items, total: Number(c.amount) || 0, paymentMode: c.payment_mode, receivedBy: c.collected_by,
    }, serverEnv);
    return pdfResponse(doc.output("arraybuffer"), fileName);
  } catch (e: unknown) {
    return NextResponse.json({ error: safeMessage(e) }, { status: 500 });
  }
}
