// One-off migration: replaces the placeholder academic fee-structure amounts with
// the real 17-row spreadsheet data (Pre Nursery/LKG/UKG/1-5, each Regular + New
// Admission, plus one shared Navodaya row applied to both its student types).
// Every total was hand-validated against the sheet's own Total column before
// transcribing here.
//
// school_fee is NOT part of the new sheet (confirmed: the school keeps charging
// it separately) and `hostel_monthly_rate`/`hostel_months` are legacy columns no
// longer driven by this flow — neither is touched by this script, so existing
// values for both are preserved automatically (targeted UPDATE, not delete+reinsert).
// navodaya_fee (the old fee-category column) is zeroed going forward since the old
// "Navodaya" fee concept is superseded by Navodaya now being its own class.
//
//   node scripts/seed-academic-fee-structure.mjs

import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "..", "data", "school.db");

const backupPath = `${DB_PATH}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
fs.copyFileSync(DB_PATH, backupPath);
console.log(`Backed up DB to ${backupPath}`);

const db = new Database(DB_PATH);
const SCHOOL = "CUITA School";
const now = new Date().toISOString();
const EDITED_BY = "System (Fee Structure Import)";

// classId -> { Regular: {...}, "New Admission": {...} }
const SHEET = {
  BBS: {
    Regular:        { applicationFee:0,   developmentFee:500,  tuitionFee:3000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2000, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:100,  booksFee:3000 },
    "New Admission":{ applicationFee:100, developmentFee:500,  tuitionFee:3000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2000, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:100,  booksFee:3000 },
  },
  LKG: {
    Regular:        { applicationFee:0,   developmentFee:500,  tuitionFee:5000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:100,  booksFee:4000 },
    "New Admission":{ applicationFee:100, developmentFee:500,  tuitionFee:5000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:100,  booksFee:4000 },
  },
  UKG: {
    Regular:        { applicationFee:0,   developmentFee:500,  tuitionFee:6000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:1000, booksFee:4000 },
    "New Admission":{ applicationFee:100, developmentFee:500,  tuitionFee:6000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:1000, booksFee:4000 },
  },
  "1": {
    Regular:        { applicationFee:0,   developmentFee:500,  tuitionFee:7000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:1000, booksFee:4000 },
    "New Admission":{ applicationFee:100, developmentFee:500,  tuitionFee:7000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:1000, booksFee:4000 },
  },
  "2": {
    Regular:        { applicationFee:0,   developmentFee:500,  tuitionFee:7000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:1000, booksFee:4000 },
    "New Admission":{ applicationFee:100, developmentFee:500,  tuitionFee:7000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:1000, booksFee:4000 },
  },
  "3": {
    Regular:        { applicationFee:0,   developmentFee:500,  tuitionFee:7000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:1000, booksFee:4000 },
    "New Admission":{ applicationFee:100, developmentFee:500,  tuitionFee:7000,  admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:2500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:0,     otherFee:1000, booksFee:4000 },
  },
  "4": {
    Regular:        { applicationFee:0,   developmentFee:500,  tuitionFee:10000, admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:3500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:38000, otherFee:1000, booksFee:5000 },
    "New Admission":{ applicationFee:100, developmentFee:500,  tuitionFee:10000, admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:3500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:38000, otherFee:1000, booksFee:5000 },
  },
  "5": {
    // Development Fee is genuinely 1000 for New Admission here (not 500 like every
    // other row) — verified against the sheet's own Total of 60,000 for this row.
    Regular:        { applicationFee:0,   developmentFee:500,  tuitionFee:10000, admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:3500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:38000, otherFee:1000, booksFee:5000 },
    "New Admission":{ applicationFee:100, developmentFee:1000, tuitionFee:10000, admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:3500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:38000, otherFee:1000, booksFee:5000 },
  },
};
// Navodaya has a single sheet row — applied identically to both student types.
const NAVODAYA_ROW = { applicationFee:100, developmentFee:1000, tuitionFee:15000, admissionFee:100, sportsFee:100, examinationFee:100, uniformFee:3500, culturalActivitiesFee:100, annualDayFee:1000, hostelFee:38000, otherFee:1000, booksFee:5000 };
SHEET.navodaya = { Regular: NAVODAYA_ROW, "New Admission": NAVODAYA_ROW };

// Validate every row against its sheet Total before writing anything.
const EXPECTED_TOTAL = {
  "BBS|Regular":10000, "BBS|New Admission":10100,
  "LKG|Regular":13500, "LKG|New Admission":13600,
  "UKG|Regular":15400, "UKG|New Admission":15500,
  "1|Regular":16400, "1|New Admission":16500,
  "2|Regular":16400, "2|New Admission":16500,
  "3|Regular":16400, "3|New Admission":16500,
  "4|Regular":59400, "4|New Admission":59500,
  "5|Regular":59400, "5|New Admission":60000,
  "navodaya|Regular":65000, "navodaya|New Admission":65000,
};
for (const [cls, byType] of Object.entries(SHEET)) {
  for (const [stype, row] of Object.entries(byType)) {
    const sum = row.applicationFee+row.developmentFee+row.tuitionFee+row.admissionFee+row.sportsFee+
                row.examinationFee+row.uniformFee+row.culturalActivitiesFee+row.annualDayFee+
                row.hostelFee+row.otherFee+row.booksFee;
    const expected = EXPECTED_TOTAL[`${cls}|${stype}`];
    if (sum !== expected) {
      throw new Error(`Row ${cls}/${stype} sums to ${sum}, expected ${expected} — aborting before writing anything.`);
    }
  }
}
console.log("All 17 rows validated against their sheet Totals.");

// Clean up the orphaned garbage class ("dsgdfrh") found during investigation.
const delGarbage = db.prepare(`DELETE FROM class_fee_structure WHERE class = 'dsgdfrh'`).run();
console.log(`Removed ${delGarbage.changes} orphaned 'dsgdfrh' class_fee_structure row(s).`);

const updateStructure = db.prepare(`
  UPDATE class_fee_structure SET
    application_fee=@applicationFee, development_fee=@developmentFee, tuition_fee=@tuitionFee,
    admission_fee=@admissionFee, sports_fee=@sportsFee, examination_fee=@examinationFee,
    uniform_fee=@uniformFee, cultural_activities_fee=@culturalActivitiesFee, annual_day_fee=@annualDayFee,
    hostel_fee=@hostelFee, other_fee=@otherFee, books_fee=@booksFee,
    navodaya_fee=0,
    last_updated_by=@editedBy, last_updated_at=@now
  WHERE school=@school AND class=@cls AND student_type=@stype AND section=''
`);
const insertHistory = db.prepare(`
  INSERT INTO fee_structure_history (fee_structure_id, school, class, section, student_type, timestamp, edited_by, changes)
  SELECT id, school, class, section, student_type, @now, @editedBy, @changes
  FROM class_fee_structure WHERE school=@school AND class=@cls AND student_type=@stype AND section=''
`);
const updateStudents = db.prepare(`
  UPDATE students SET
    application_fee=@applicationFee, development_fee=@developmentFee, tuition_fee=@tuitionFee,
    admission_fee=@admissionFee, sports_fee=@sportsFee, examination_fee=@examinationFee,
    uniform_fee=@uniformFee, cultural_activities_fee=@culturalActivitiesFee, annual_day_fee=@annualDayFee,
    hostel_fee=@hostelFee, other_fee=@otherFee, books_fee=@booksFee,
    navodaya_fee=0
  WHERE school=@school AND class=@cls AND student_type=@stype AND is_active=1
`);

let structureRowsMissing = [];
let totalStudentsUpdated = 0;
for (const [cls, byType] of Object.entries(SHEET)) {
  for (const [stype, row] of Object.entries(byType)) {
    const params = { ...row, school: SCHOOL, cls, stype, editedBy: EDITED_BY, now };
    const info = updateStructure.run(params);
    if (info.changes === 0) {
      structureRowsMissing.push(`${cls}/${stype}`);
      continue;
    }
    insertHistory.run({ school: SCHOOL, cls, stype, now, editedBy: EDITED_BY, changes: "Imported real fee structure from school spreadsheet" });
    const studentsInfo = updateStudents.run(params);
    totalStudentsUpdated += studentsInfo.changes;
    console.log(`Updated ${cls}/${stype} template + ${studentsInfo.changes} active student(s).`);
  }
}

if (structureRowsMissing.length > 0) {
  console.log(`\nWARNING: no existing class_fee_structure row found (so nothing was updated) for: ${structureRowsMissing.join(", ")}`);
}

console.log(`\nDone. ${totalStudentsUpdated} active student record(s) updated in total.`);

const finalRows = db.prepare(`
  SELECT class, student_type, application_fee, development_fee, tuition_fee, admission_fee,
         sports_fee, examination_fee, uniform_fee, cultural_activities_fee, annual_day_fee,
         hostel_fee, other_fee, books_fee, school_fee
  FROM class_fee_structure WHERE school = ? ORDER BY class, student_type
`).all(SCHOOL);
console.log("\nFinal class_fee_structure rows:");
console.table(finalRows);

db.close();
