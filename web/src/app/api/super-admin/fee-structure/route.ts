import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SCHOOL } from "@/config/school.config";
import { runMigrations } from "@/lib/migrate";

export async function GET() {
  await runMigrations();
  try {
    const rows = await pool.query(`
      SELECT cfs.*,
        COALESCE((
          SELECT json_group_array(json_object('timestamp',fsh.timestamp,'editedBy',fsh.edited_by,'changes',fsh.changes) ORDER BY fsh.timestamp)
          FROM fee_structure_history fsh WHERE fsh.fee_structure_id = cfs.id
        ), '[]') AS edit_history
      FROM class_fee_structure cfs
      ORDER BY school, class, section, student_type
    `);
    const feeStructures = rows.rows.map((row: any) => ({
      ...row,
      edit_history: row.edit_history ? JSON.parse(row.edit_history) : [],
    }));
    return NextResponse.json({ feeStructures });
  } catch (e: any) {
    return NextResponse.json({ feeStructures: [], error: safeMessage(e) });
  }
}

const FEE_FIELDS: { key: string; col: string; label: string }[] = [
  { key: "applicationFee",         col: "application_fee",          label: "Application Fee" },
  { key: "admissionFee",           col: "admission_fee",            label: "Admission Fee" },
  { key: "tuitionFee",             col: "tuition_fee",              label: "Tuition Fee" },
  { key: "sportsFee",              col: "sports_fee",               label: "Sports Fee" },
  { key: "examinationFee",         col: "examination_fee",          label: "Examination Fee" },
  { key: "uniformFee",             col: "uniform_fee",              label: "Uniform Fee" },
  { key: "culturalActivitiesFee",  col: "cultural_activities_fee",  label: "Cultural Activities" },
  { key: "annualDayFee",           col: "annual_day_fee",           label: "Annual Day" },
  { key: "hostelFee",              col: "hostel_fee",               label: "Hostel Fee" },
  { key: "booksFee",               col: "books_fee",                label: "Books Fee" },
  { key: "otherFee",               col: "other_fee",                label: "Other Fee" },
  { key: "developmentFee",         col: "development_fee",          label: "Development Fee" },
];

export async function POST(req: NextRequest) {
  await runMigrations();
  try {
    const b   = await req.json();
    for (const [k, v] of Object.entries(b)) {
      if (/fee|amount/i.test(k) && typeof v === "number" && v < 0) return NextResponse.json({ error: "Fee amounts cannot be negative." }, { status: 400 });
    }
    const now = new Date().toISOString();
    const section = b.section ?? "";
    const school  = b.school  || SCHOOL.shortName;
    const cls     = b.class   || "1";
    const stype   = b.studentType || "Regular";
    const id = `${school}__${cls}__${section}__${stype}`.replace(/\s+/g, "_");
    const editedBy = b.lastUpdatedBy || "Super Admin";

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const existing = await client.query(
        `SELECT * FROM class_fee_structure WHERE school=$1 AND class=$2 AND student_type=$3 AND section=$4`,
        [school, cls, stype, section]
      );

      if (existing.rows.length > 0) {
        const before = existing.rows[0] as Record<string, unknown>;
        const realId = String(before.id); // legacy rows may use an older id format than the one computed above
        const diffs: string[] = [];
        for (const f of FEE_FIELDS) {
          const oldVal = Number(before[f.col]) || 0;
          const newVal = Number(b[f.key]) || 0;
          if (oldVal !== newVal) diffs.push(`${f.label}: ₹${oldVal.toLocaleString("en-IN")} → ₹${newVal.toLocaleString("en-IN")}`);
        }

        await client.query(
          `UPDATE class_fee_structure SET
             application_fee=$1, admission_fee=$2, tuition_fee=$3,
             sports_fee=$4, examination_fee=$5, uniform_fee=$6, cultural_activities_fee=$7,
             annual_day_fee=$8, hostel_fee=$9,
             books_fee=$10, other_fee=$11, development_fee=$12,
             last_updated_by=$13, last_updated_at=$14
           WHERE school=$15 AND class=$16 AND student_type=$17 AND section=$18`,
          [
            b.applicationFee || 0, b.admissionFee || 0, b.tuitionFee || 0,
            b.sportsFee || 0, b.examinationFee || 0, b.uniformFee || 0, b.culturalActivitiesFee || 0,
            b.annualDayFee || 0, b.hostelFee || 0,
            b.booksFee || 0, b.otherFee || 0, b.developmentFee || 0,
            editedBy, now,
            school, cls, stype, section,
          ]
        );

        if (diffs.length > 0) {
          await client.query(
            `INSERT INTO fee_structure_history (fee_structure_id, school, class, section, student_type, timestamp, edited_by, changes)
             VALUES ($1,$2,$3,$4,$5,CURRENT_TIMESTAMP,$6,$7)`,
            [realId, school, cls, section, stype, editedBy, diffs.join("; ")]
          );
        }
      } else {
        await client.query(
          `INSERT INTO class_fee_structure
             (id, school, class, section, student_type,
              application_fee, admission_fee, tuition_fee,
              sports_fee, examination_fee, uniform_fee, cultural_activities_fee,
              annual_day_fee, hostel_fee,
              books_fee, other_fee, development_fee,
              last_updated_by, last_updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
          [
            id, school, cls, section, stype,
            b.applicationFee || 0, b.admissionFee || 0, b.tuitionFee || 0,
            b.sportsFee || 0, b.examinationFee || 0, b.uniformFee || 0, b.culturalActivitiesFee || 0,
            b.annualDayFee || 0, b.hostelFee || 0,
            b.booksFee || 0, b.otherFee || 0, b.developmentFee || 0,
            editedBy, now,
          ]
        );
        await client.query(
          `INSERT INTO fee_structure_history (fee_structure_id, school, class, section, student_type, timestamp, edited_by, changes)
           VALUES ($1,$2,$3,$4,$5,CURRENT_TIMESTAMP,$6,$7)`,
          [id, school, cls, section, stype, editedBy, "Fee structure created"]
        );
      }

      // Apply the updated template to every currently-active student in this
      // school/class/studentType — base fee amounts only, never their individual
      // discounts (those are per-student concessions). A blank section on the fee
      // structure row (the common case for K-10 classes, which aren't normally
      // fee-differentiated by classroom section A/B/C) means "applies to every
      // section of this class" — only PU College streams (Arts/Commerce/Science)
      // use a real, section-specific fee structure row, so only those should be
      // matched exactly.
      const applyResult = await client.query(
        `UPDATE students SET
           application_fee=$1, admission_fee=$2, tuition_fee=$3,
           sports_fee=$4, examination_fee=$5, uniform_fee=$6, cultural_activities_fee=$7,
           annual_day_fee=$8, hostel_fee=$9,
           books_fee=$10, other_fee=$11, development_fee=$12
         WHERE school=$13 AND class=$14 AND ($15 = '' OR section=$15) AND student_type=$16 AND is_active=true`,
        [
          b.applicationFee || 0, b.admissionFee || 0, b.tuitionFee || 0,
          b.sportsFee || 0, b.examinationFee || 0, b.uniformFee || 0, b.culturalActivitiesFee || 0,
          b.annualDayFee || 0, b.hostelFee || 0,
          b.booksFee || 0, b.otherFee || 0, b.developmentFee || 0,
          school, cls, section, stype,
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, studentsUpdated: applyResult.rowCount ?? 0 });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (e: any) {
    return dbError(e);
  }
}
