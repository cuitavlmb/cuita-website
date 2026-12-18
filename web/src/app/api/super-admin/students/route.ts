import { SCHOOL, academicYearLabel, schoolDate } from "@/config/school.config";
import { NextRequest, NextResponse } from "next/server";
import { cleanPen, cleanOtherDetails, cleanFatherAadhaar } from "@/lib/studentExtraFields";
import pool from "@/lib/db";
import { resolveTransport } from "@/lib/transport";
import { runMigrations } from "@/lib/migrate";
import { friendlyDbError, safeMessage } from "@/lib/dbErrors";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const school = searchParams.get("school");
    const cls = searchParams.get("class");
    const section = searchParams.get("section");
    const status = searchParams.get("status") || "active"; // active | inactive | all

    let where = status === "all" ? "WHERE 1=1" : `WHERE s.is_active = ${status === "inactive" ? "false" : "true"}`;
    const params: unknown[] = [];
    let i = 1;
    if (school) { where += ` AND s.school = $${i++}`; params.push(school); }
    if (cls)    { where += ` AND s.class = $${i++}`; params.push(cls); }
    if (section){ where += ` AND s.section = $${i++}`; params.push(section); }

    const rows = await pool.query(`
      SELECT s.*,
        COALESCE(json_group_array(json_object('id',scf.id,'student_id',scf.student_id,'name',scf.name,'amount',scf.amount,'discount',scf.discount) ORDER BY scf.id) FILTER (WHERE scf.id IS NOT NULL), '[]') AS custom_fees,
        COALESCE((
          SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
          FROM edit_history eh WHERE eh.entity_type='student' AND eh.entity_id=s.id
        ), '[]') AS edit_history,
        COALESCE(fc_sum.fees_paid, 0) AS fees_paid,
        EXISTS(SELECT 1 FROM parent_logins pl WHERE pl.username = s.father_phone) AS father_has_login
      FROM students s
      LEFT JOIN student_custom_fees scf ON scf.student_id = s.id
      LEFT JOIN (SELECT student_id, SUM(amount) AS fees_paid FROM fee_collections GROUP BY student_id) fc_sum ON fc_sum.student_id = s.id
      ${where}
      GROUP BY s.id, fc_sum.fees_paid
      ORDER BY s.school, s.class, s.section, s.roll_no
    `, params);

    const students = rows.rows.map((row: any) => ({
      ...row,
      custom_fees: row.custom_fees ? JSON.parse(row.custom_fees) : [],
      edit_history: row.edit_history ? JSON.parse(row.edit_history) : [],
      fee_edits: row.fee_edits ? JSON.parse(row.fee_edits) : [],
    }));

    return NextResponse.json({ students });
  } catch (e: any) {
    return NextResponse.json({ students: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  await runMigrations();
  try {
    const b = await req.json();
    if (!String(b.name ?? "").trim()) return NextResponse.json({ error: "Student name is required." }, { status: 400 });
    const now = schoolDate();
    const createdBy = b.createdBy || "Super Admin";
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const t = await resolveTransport(client, b);
      if (!t.ok) { await client.query("ROLLBACK"); return NextResponse.json({ error: t.error }, { status: 400 }); }
      const r = await client.query(`
        INSERT INTO students (
          roll_no, reg_no, admission_number, name, class, section, school, student_type,
          dob, age, gender, father_name, mother_name, father_phone, mother_phone,
          admission_year, date_of_admission, aadhaar, pincode, caste, village, taluk, city,
          application_fee, application_fee_discount, tuition_fee, tuition_fee_discount,
          van_fee, van_fee_discount,
          hostel_fee, hostel_fee_discount,
          hostel_from_date, hostel_to_date,
          development_fee, development_fee_discount,
          previous_year_pending, previous_year_pending_discount,
          other_fee, other_fee_discount,
          admission_fee, admission_fee_discount, sports_fee, sports_fee_discount,
          examination_fee, examination_fee_discount, uniform_fee, uniform_fee_discount,
          cultural_activities_fee, cultural_activities_fee_discount,
          annual_day_fee, annual_day_fee_discount, books_fee, books_fee_discount,
          has_transport, has_hostel, is_rto, transport_route_id, drop_point,
          fee_edits,
          created_by, created_at, last_edited_by, last_edited_at,
          sats_number, has_navodaya, pen_number, other_details, father_aadhaar
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,
          $24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,
          $40,$41,$42,$43,$44,$45,$46,$47,$48,$49,$50,$51,$52,$53,$54,$55,
          $56,$57,$58,$59,$60,$61,$62,$63,$64,$65,$66,$67,$68
        ) RETURNING id
      `, [
        b.rollNo||null, b.regNo||null, b.admissionNumber||null, b.name, b.class, b.section,
        b.school||SCHOOL.shortName, b.studentType||"Regular",
        b.dob||now, b.age||0, b.gender||"Male",
        b.fatherName||"", b.motherName||"", b.fatherPhone||"", b.motherPhone||"",
        b.admissionYear||academicYearLabel(), b.dateOfAdmission||now,
        b.aadhaar||null, b.pincode||null, b.caste||null, b.village||null, b.taluk||null, b.city||null,
        b.applicationFee||0, b.applicationFeeDiscount||0,
        b.tuitionFee||0, b.tuitionFeeDiscount||0,
        b.vanFee||0, b.vanFeeDiscount||0,
        b.hostelFee||0, b.hostelFeeDiscount||0,
        b.hostelFromDate||null, b.hostelToDate||null,
        b.developmentFee||0, b.developmentFeeDiscount||0,
        b.previousYearPending||0, b.previousYearPendingDiscount||0,
        b.otherFee||0, b.otherFeeDiscount||0,
        b.admissionFee||0, b.admissionFeeDiscount||0,
        b.sportsFee||0, b.sportsFeeDiscount||0,
        b.examinationFee||0, b.examinationFeeDiscount||0,
        b.uniformFee||0, b.uniformFeeDiscount||0,
        b.culturalActivitiesFee||0, b.culturalActivitiesFeeDiscount||0,
        b.annualDayFee||0, b.annualDayFeeDiscount||0,
        b.booksFee||0, b.booksFeeDiscount||0,
        b.hasTransport||false, b.hasHostel||false, b.isRTO||false,
        t.routeId, t.dropPoint,
        JSON.stringify(b.feeEdits||[]),
        createdBy, now, createdBy, now,
        b.satsNumber||null,
        b.hasNavodaya ? 1 : 0,
        cleanPen(b.penNumber), cleanOtherDetails(b.otherDetails),
        cleanFatherAadhaar(b.fatherAadhaar) ?? null,
      ]);
      const id = r.rows[0].id;
      // Generate human-readable student_id
      const studentId = `STU-${String(id).padStart(5, "0")}`;
      await client.query(
        `UPDATE students SET student_id = $2 WHERE id = $1`,
        [id, studentId]
      );
      await client.query(`UPDATE students SET drop_village_id = $2 WHERE id = $1`, [id, t.villageId]);
      if (b.customFees?.length) {
        for (const cf of b.customFees) {
          await client.query(
            `INSERT INTO student_custom_fees (id, student_id, name, amount, discount) VALUES ($1,$2,$3,$4,$5)`,
            [cf.id||`cf-${id}-${Date.now()}`, id, cf.name, cf.amount||0, cf.discount||0]
          );
        }
      }
      await client.query("COMMIT");
      return NextResponse.json({ id, studentId });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (e: any) {
    const { status, message } = friendlyDbError(e);
    return NextResponse.json({ error: message }, { status });
  }
}
