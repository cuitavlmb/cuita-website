import { SCHOOL, academicYearLabel, schoolDate } from "@/config/school.config";
import { getSession } from "@/lib/auth";
import { notifyFinanceEdited } from "@/lib/staffNotify";
import { NextRequest, NextResponse } from "next/server";
import { cleanPen, cleanOtherDetails, cleanFatherAadhaar } from "@/lib/studentExtraFields";
import pool from "@/lib/db";
import { resolveTransport } from "@/lib/transport";
import { friendlyDbError, dbError } from "@/lib/dbErrors";

type Ctx = { params: Promise<{ id: string }> };

function parseJSON<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== "string") return value as T;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

export async function GET(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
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
      WHERE s.id = $1
      GROUP BY s.id, fc_sum.fees_paid
    `, [id]);
    if (!rows.rows[0]) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const row = rows.rows[0] as any;
    const student = {
      ...row,
      custom_fees: parseJSON(row.custom_fees, []),
      edit_history: parseJSON(row.edit_history, []),
      fee_edits: parseJSON(row.fee_edits, []),
    };
    return NextResponse.json({ student });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    const now = schoolDate();
    const editedBy = b.editedBy || "Super Admin";
    let after: (() => Promise<void>) | null = null;   // told after the connection is given back (never while it is held)
    const who = await getSession(req);   // read the login BEFORE taking the database connection (the check itself queries the database)
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const t = await resolveTransport(client, b);
      if (!t.ok) { await client.query("ROLLBACK"); return NextResponse.json({ error: t.error }, { status: 400 }); }
      await client.query(`
        UPDATE students SET
          roll_no=$1, reg_no=$2, name=$3, class=$4, section=$5, school=$6, student_type=$7,
          dob=$8, age=$9, gender=$10, father_name=$11, mother_name=$12,
          father_phone=$13, mother_phone=$14, admission_year=$15, date_of_admission=$16,
          aadhaar=$17, pincode=$18, caste=$19, village=$20, taluk=$21, city=$22,
          application_fee=$23, application_fee_discount=$24,
          tuition_fee=$25, tuition_fee_discount=$26,
          van_fee=$27, van_fee_discount=$28,
          hostel_fee=$29, hostel_fee_discount=$30,
          hostel_from_date=$31, hostel_to_date=$32,
          development_fee=$33, development_fee_discount=$34,
          previous_year_pending=$35, previous_year_pending_discount=$36,
          other_fee=$37, other_fee_discount=$38,
          admission_fee=$39, admission_fee_discount=$40,
          sports_fee=$41, sports_fee_discount=$42,
          examination_fee=$43, examination_fee_discount=$44,
          uniform_fee=$45, uniform_fee_discount=$46,
          cultural_activities_fee=$47, cultural_activities_fee_discount=$48,
          annual_day_fee=$49, annual_day_fee_discount=$50,
          books_fee=$51, books_fee_discount=$52,
          has_transport=$53, has_hostel=$54, is_rto=$55,
          transport_route_id=$56, drop_point=$57,
          fee_edits=COALESCE($58, fee_edits),
          last_edited_by=$59, last_edited_at=$60,
          sats_number=$61, has_navodaya=$62,
          admission_number = CASE WHEN $63 = 1 THEN $64 ELSE admission_number END,
          pen_number = CASE WHEN $66 = 1 THEN $67 ELSE pen_number END,
          other_details = CASE WHEN $68 = 1 THEN $69 ELSE other_details END,
          father_aadhaar = CASE WHEN $70 = 1 THEN $71 ELSE father_aadhaar END
        WHERE id=$65
      `, [
        b.rollNo||"", b.regNo||"", b.name||"", b.class||"", b.section||"",
        b.school||SCHOOL.shortName, b.studentType||"Regular",
        b.dob, b.age||0, b.gender||"Male",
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
        b.feeEdits !== undefined ? JSON.stringify(b.feeEdits) : null,
        editedBy, now, b.satsNumber||null, b.hasNavodaya ? 1 : 0,
        // the admission number is saved whenever the request carries it (an empty value clears it); a request without it keeps the old one
        b.admissionNumber !== undefined ? 1 : 0, String(b.admissionNumber ?? "").trim() || null,
        id,
        // PEN and Other details: saved when the request carries them (an empty value clears them); otherwise the old ones stay
        b.penNumber !== undefined ? 1 : 0, cleanPen(b.penNumber),
        b.otherDetails !== undefined ? 1 : 0, cleanOtherDetails(b.otherDetails),
        b.fatherAadhaar !== undefined ? 1 : 0, cleanFatherAadhaar(b.fatherAadhaar) ?? null,
      ]);
      await client.query(`UPDATE students SET drop_village_id = $2 WHERE id = $1`, [id, t.villageId]);
      if (b.changes) {
        await client.query(`INSERT INTO edit_history (entity_type, entity_id, timestamp, edited_by, changes) VALUES ('student',$1,CURRENT_TIMESTAMP,$2,$3)`, [id, editedBy, b.changes]);
      }
      if (b.customFees !== undefined) {
        await client.query(`DELETE FROM student_custom_fees WHERE student_id=$1`, [id]);
        for (const cf of (b.customFees || [])) {
          await client.query(`INSERT INTO student_custom_fees (id, student_id, name, amount, discount) VALUES ($1,$2,$3,$4,$5)`,
            [cf.id||`cf-${id}-${Date.now()}`, id, cf.name, cf.amount||0, cf.discount||0]);
        }
      }
      await client.query("COMMIT");
      if ((Array.isArray(b.feeEdits) && b.feeEdits.length > 0) || b.customFees !== undefined) {
        after = () => notifyFinanceEdited(`Fee details of ${b.name || "a student"} were edited${b.changes ? " (" + b.changes + ")" : ""}.`, who);
      }
      return NextResponse.json({ ok: true });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); await after?.(); }
  } catch (e: any) {
    const { status, message } = friendlyDbError(e);
    return NextResponse.json({ error: message }, { status });
  }
}

// Toggle is_active — used for "deactivate" (soft delete) and "restore" from the
// Inactive Students view. Never removes the row, so fee/attendance/exam history stays intact.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    const isActive = !!b.isActive;
    const editedBy = b.editedBy || "Super Admin";
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`UPDATE students SET is_active=$1 WHERE id=$2`, [isActive, id]);
      await client.query(
        `INSERT INTO edit_history (entity_type, entity_id, timestamp, edited_by, changes) VALUES ('student',$1,CURRENT_TIMESTAMP,$2,$3)`,
        [id, editedBy, isActive ? "Reactivated student" : "Marked student inactive"]
      );
      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}

// Plain-word names for records that keep a student from being deleted: [one, many]
const BLOCKER_NAMES: Record<string, [string, string]> = {
  attendance_entries: ["attendance record", "attendance records"],
  student_exam_marks: ["exam marks entry", "exam marks entries"],
};
// Deleted by the route itself before the student, so they never block
const DELETED_WITH_STUDENT = new Set(["fee_collections", "student_custom_fees"]);

/** e.g. "1 attendance record and 2 exam marks entries", or "" when nothing blocks the delete. */
async function describeDeleteBlockers(client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }, id: string): Promise<string> {
  const links = await client.query(
    `SELECT m.name AS tbl, p."from" AS col FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) p
     WHERE m.type='table' AND p."table"='students' AND upper(p.on_delete) <> 'CASCADE'`);
  const parts: string[] = [];
  for (const { tbl, col } of links.rows) {
    if (DELETED_WITH_STUDENT.has(tbl) || !/^\w+$/.test(tbl) || !/^\w+$/.test(col)) continue;
    const r = await client.query(`SELECT COUNT(*) AS n FROM "${tbl}" WHERE "${col}"=$1`, [id]);
    const n = Number(r.rows[0]?.n || 0);
    if (n === 0) continue;
    const [one, many] = BLOCKER_NAMES[tbl] ?? [tbl.replace(/_/g, " ") + " record", tbl.replace(/_/g, " ") + " records"];
    parts.push(`${n} ${n === 1 ? one : many}`);
  }
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

// Permanent delete — only allowed for students already marked inactive, so this can
// only be reached via the Inactive Students view's "Delete Permanently" action.
export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const check = await client.query(`SELECT is_active, name FROM students WHERE id=$1`, [id]);
    if (!check.rows[0]) { await client.query("ROLLBACK"); return NextResponse.json({ error: "Not found" }, { status: 404 }); }
    if (check.rows[0].is_active) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Mark the student inactive before deleting permanently" }, { status: 400 });
    }
    // Records that the database will not let go of (links without ON DELETE CASCADE): name them
    // in plain words instead of the generic "linked to other records" message.
    const blockers = await describeDeleteBlockers(client, id);
    if (blockers) {
      await client.query("ROLLBACK");
      const name = String(check.rows[0].name || "This student");
      return NextResponse.json({ error: `${name} can't be deleted because they still have ${blockers}.` }, { status: 409 });
    }
    await client.query(`DELETE FROM student_custom_fees  WHERE student_id=$1`, [id]);
    await client.query(`DELETE FROM fee_collections       WHERE student_id=$1`, [id]);
    await client.query(`DELETE FROM edit_history          WHERE entity_type='student' AND entity_id=$1`, [id]);
    await client.query(`DELETE FROM students              WHERE id=$1`, [id]);
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    await client.query("ROLLBACK");
    return dbError(e);
  } finally {
    client.release();
  }
}
