import { notifyStudents, notifyAllParents, notifyClass } from "@/lib/notify";
import { notifyFeeCollected } from "@/lib/staffNotify";
import { isMoney } from "@/lib/validate";
import { calcStudentTotalFee, feeInputFromRow } from "@/lib/feeCalc";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { schoolDate, schoolTime, SCHOOL } from "@/config/school.config";
import { getSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const school = searchParams.get("school");
    const studentId = searchParams.get("student_id");
    let where = "WHERE 1=1";
    const params: unknown[] = [];
    let i = 1;
    if (school)    { where += ` AND school = $${i++}`; params.push(school); }
    if (studentId) { where += ` AND student_id = $${i++}`; params.push(studentId); }
    const rows = await pool.query(`SELECT * FROM fee_collections ${where} ORDER BY date DESC, time DESC`, params);
    return NextResponse.json({ feeCollections: rows.rows });
  } catch (e: any) {
    return NextResponse.json({ feeCollections: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const amount = Number(b.amount);
    if (!b.studentId) return NextResponse.json({ error: "Student is required." }, { status: 400 });
    if (!isMoney(b.amount) || !(amount > 0)) return NextResponse.json({ error: "Amount must be a number greater than zero." }, { status: 400 });
    const stu = (await pool.query(`SELECT * FROM students WHERE id=$1`, [b.studentId])).rows[0] as any;
    if (!stu) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    const parts = [b.fbTuitionFee, b.fbApplicationFee, b.fbVanFee, b.fbHostelFee, b.fbDevelopmentFee, b.fbPreviousYearPending, b.fbOther, b.fbAdmissionFee, b.fbSportsFee, b.fbExaminationFee, b.fbUniformFee, b.fbCulturalActivitiesFee, b.fbAnnualDayFee, b.fbBooksFee].map(x => Number(x) || 0);
    if (parts.some(x => x < 0)) return NextResponse.json({ error: "Fee amounts cannot be negative." }, { status: 400 });
    const partsTotal = parts.reduce((a, c) => a + c, 0);
    if (partsTotal > 0 && Math.abs(partsTotal - amount) > 0.5) return NextResponse.json({ error: "The fee breakdown does not add up to the amount paid." }, { status: 400 });
    // never take more than what is still due
    const customFees = (await pool.query(`SELECT id, student_id, name, amount, discount FROM student_custom_fees WHERE student_id=$1`, [b.studentId])).rows;
    const paid = Number(((await pool.query(`SELECT COALESCE(SUM(amount),0) AS paid FROM fee_collections WHERE student_id=$1`, [b.studentId])).rows[0] as any).paid) || 0;
    const totalFee = calcStudentTotalFee(feeInputFromRow({ ...stu, custom_fees: customFees }));
    if (amount > Math.max(0, totalFee - paid) + 0.5) return NextResponse.json({ error: "The amount is more than the fee still due for this student." }, { status: 400 });
    const now = schoolDate();
    const timeNow = schoolTime();
    const r = await pool.query(`
      INSERT INTO fee_collections (
        student_id, student_name, class, section, school, roll_no, admission_number,
        date, time, receipt_no, amount,
        fb_tuition_fee, fb_application_fee, fb_van_fee,
        fb_hostel_fee, fb_development_fee, fb_previous_year_pending, fb_other,
        fb_admission_fee, fb_sports_fee, fb_examination_fee, fb_uniform_fee,
        fb_cultural_activities_fee, fb_annual_day_fee, fb_books_fee,
        payment_mode, collected_by, remarks
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)
      RETURNING id
    `, [
      b.studentId, b.studentName||"", b.class||"", b.section||"", b.school||"", b.rollNo||"", b.admissionNumber||null,
      b.date||now, b.time||timeNow, b.receiptNo||`REC-${Date.now()}`, b.amount||0,
      b.fbTuitionFee||0, b.fbApplicationFee||0, b.fbVanFee||0,
      b.fbHostelFee||0, b.fbDevelopmentFee||0, b.fbPreviousYearPending||0, b.fbOther||0,
      b.fbAdmissionFee||0, b.fbSportsFee||0, b.fbExaminationFee||0, b.fbUniformFee||0,
      b.fbCulturalActivitiesFee||0, b.fbAnnualDayFee||0, b.fbBooksFee||0,
      b.paymentMode||"Cash", b.collectedBy||(await getSession(req))?.name||"Super Admin", b.remarks||null,
    ]);
    await notifyStudents([{ studentId: Number(b.studentId), type: "fee", title: "Fee payment received",
      body: `Payment of Rs ${amount} received for {name}${b.receiptNo ? " (receipt " + b.receiptNo + ")" : ""}.`, key: `fee-${r.rows[0].id}` }]);
    await notifyFeeCollected({ student: String(b.studentName || "a student"), amount, receipt: b.receiptNo }, await getSession(req));
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return dbError(e);
  }
}
