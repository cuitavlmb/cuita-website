// One-off reset: deletes the entire current student roster (and every row that
// hangs off it — fee collections, attendance entries, exam marks, student-scoped
// edit history) and seeds 3 synthetic test students per class-section (one
// hostel + one transport + one neither where hostel has a real fee; two
// transport + one neither elsewhere, since those classes' hostel fee is ₹0).
// Every fee amount is read live from class_fee_structure (not hardcoded), every
// transport assignment uses a real seeded route + village + the real ₹/km rate,
// so the roster exercises the same fee/hostel/transport logic as real data.
//
//   node scripts/reset-student-roster.mjs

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
const today = now.split("T")[0];
const ACTOR = "System (Roster Reset)";

// ── 1. Delete the current roster, FK-safe order ─────────────────────────────
const delCounts = {};
delCounts.fee_collections    = db.prepare(`DELETE FROM fee_collections`).run().changes;
delCounts.attendance_entries = db.prepare(`DELETE FROM attendance_entries`).run().changes;
delCounts.student_exam_marks = db.prepare(`DELETE FROM student_exam_marks`).run().changes; // subject_marks cascades
delCounts.attendance_records = db.prepare(`DELETE FROM attendance_records`).run().changes;
delCounts.edit_history       = db.prepare(`DELETE FROM edit_history WHERE entity_type='student'`).run().changes;
delCounts.students           = db.prepare(`DELETE FROM students`).run().changes; // student_custom_fees/student_fee_edits/parent_messages cascade
db.prepare(`DELETE FROM sqlite_sequence WHERE name='students'`).run();
console.log("Deleted:", delCounts);

// ── 2. Read live templates (fee structure, routes, transport rate, sections) ─
const feeRows = db.prepare(`SELECT * FROM class_fee_structure WHERE school=? AND section=''`).all(SCHOOL);
const feeByKey = {};
for (const r of feeRows) feeByKey[`${r.class}|${r.student_type}`] = r;

const routes = db.prepare(`SELECT id, areas FROM routes WHERE school=?`).all(SCHOOL)
  .map(r => ({ id: r.id, areas: JSON.parse(r.areas || "[]") }))
  .filter(r => r.areas.length > 0);

const rateRow = db.prepare(`SELECT value FROM system_settings WHERE key='transport_rate_per_km'`).get();
const ratePerKm = Number(rateRow?.value) || 0;

const classRows = db.prepare(`SELECT id, sections FROM class_structure`).all();
const sectionsByClass = {};
for (const c of classRows) sectionsByClass[c.id] = JSON.parse(c.sections || "[]");

// ── 3. Name pools + helpers ──────────────────────────────────────────────────
const MALE_NAMES   = ["Arjun","Rohan","Aditya","Vikram","Karthik","Suresh","Manoj","Ravi","Ganesh","Prakash","Naveen","Harish","Deepak","Anil","Vijay","Sanjay","Mahesh","Rakesh","Sunil","Dinesh"];
const FEMALE_NAMES = ["Priya","Ananya","Divya","Shreya","Pooja","Kavya","Lakshmi","Meena","Sunita","Radha","Swathi","Deepa","Nisha","Anjali","Vani","Geetha","Latha","Usha","Jyothi","Nandini"];
const LAST_NAMES   = ["Kumar","Reddy","Gowda","Shetty","Naik","Hegde","Rao","Murthy","Nayak","Patil","Shastry","Acharya","Pai","Bhat","Kamath"];

const AGE_BY_CLASS = { BBS: 4, LKG: 5, UKG: 6, "1": 7, "2": 8, "3": 9, "4": 10, "5": 11, navodaya: 11 };
const HOSTEL_CLASSES = new Set(["4", "5", "navodaya"]);

function dobForAge(age, offsetDays) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - age);
  d.setDate(d.getDate() - (offsetDays % 28));
  return d.toISOString().split("T")[0];
}

let globalIndex = 0; // drives unique phone numbers + name variety across the whole run
let routeCursor = 0;

// 3 students per class-section is enough for test data — one of each combination
// where it's meaningful: hostel-eligible classes (4/5/Navodaya) get 1 hostel + 1
// transport + 1 neither; everywhere else (hostel fee is ₹0 there) gets 2 transport
// + 1 neither instead of a meaningless ₹0 "hostel" student.
function bucketPlanForSection(classId) {
  return HOSTEL_CLASSES.has(classId) ? ["hostel", "transport", "neither"] : ["transport", "transport", "neither"];
}

// ── 4. Insert ────────────────────────────────────────────────────────────────
const insertStudent = db.prepare(`
  INSERT INTO students (
    roll_no, reg_no, admission_number, name, class, section, school, student_type,
    dob, age, gender, father_name, mother_name, father_phone, mother_phone,
    admission_year, date_of_admission, aadhaar, pincode, caste, village, taluk, city,
    application_fee, application_fee_discount, tuition_fee, tuition_fee_discount,
    school_fee, school_fee_discount, van_fee, van_fee_discount,
    hostel_fee, hostel_fee_discount, hostel_monthly_rate, hostel_months,
    hostel_from_date, hostel_to_date,
    navodaya_fee, navodaya_fee_discount, development_fee, development_fee_discount,
    previous_year_pending, previous_year_pending_discount,
    other_fee, other_fee_discount,
    admission_fee, admission_fee_discount, sports_fee, sports_fee_discount,
    examination_fee, examination_fee_discount, uniform_fee, uniform_fee_discount,
    cultural_activities_fee, cultural_activities_fee_discount,
    annual_day_fee, annual_day_fee_discount, books_fee, books_fee_discount,
    has_transport, has_hostel, is_rto, transport_route_id, drop_point,
    fee_edits, is_active,
    created_by, created_at, last_edited_by, last_edited_at
  ) VALUES (
    @rollNo, NULL, NULL, @name, @class, @section, @school, @studentType,
    @dob, @age, @gender, @fatherName, @motherName, @fatherPhone, @motherPhone,
    @admissionYear, @dateOfAdmission, NULL, NULL, NULL, @village, NULL, NULL,
    @applicationFee, 0, @tuitionFee, 0,
    @schoolFee, 0, @vanFee, 0,
    @hostelFee, 0, 0, 0,
    NULL, NULL,
    @navodayaFee, 0, @developmentFee, 0,
    0, 0,
    @otherFee, 0,
    @admissionFee, 0, @sportsFee, 0,
    @examinationFee, 0, @uniformFee, 0,
    @culturalActivitiesFee, 0,
    @annualDayFee, 0, @booksFee, 0,
    @hasTransport, @hasHostel, 0, @transportRouteId, @dropPoint,
    '[]', 1,
    @createdBy, @createdAt, @createdBy, @createdAt
  )
`);
const updateStudentId = db.prepare(`UPDATE students SET student_id=? WHERE id=?`);

const summary = {}; // classId -> { hostel, transport, neither, Regular, "New Admission" }

const insertMany = db.transaction(() => {
  for (const classId of Object.keys(AGE_BY_CLASS)) {
    const sections = sectionsByClass[classId]?.length ? sectionsByClass[classId] : ["A"];
    summary[classId] = { hostel: 0, transport: 0, neither: 0, Regular: 0, "New Admission": 0 };

    for (const section of sections) {
    const buckets = bucketPlanForSection(classId); // 3 students per section: one per bucket
    for (let i = 0; i < 3; i++) {
      const bucket = buckets[i];
      const studentType = i === 2 ? "New Admission" : "Regular"; // 2 Regular + 1 New Admission per section
      const isMale = globalIndex % 2 === 0;
      const firstName = isMale ? MALE_NAMES[globalIndex % MALE_NAMES.length] : FEMALE_NAMES[globalIndex % FEMALE_NAMES.length];
      const lastName = LAST_NAMES[(globalIndex + 3) % LAST_NAMES.length];
      const fatherFirst = MALE_NAMES[(globalIndex + 7) % MALE_NAMES.length];
      const motherFirst = FEMALE_NAMES[(globalIndex + 11) % FEMALE_NAMES.length];
      const phoneSuffix = String(globalIndex + 1).padStart(5, "0");

      const fee = feeByKey[`${classId}|${studentType}`];
      if (!fee) throw new Error(`No class_fee_structure row for ${classId}/${studentType} — aborting.`);

      let hasTransport = false, hasHostel = false, vanFee = 0, transportRouteId = null, dropPoint = null, village = null;
      if (bucket === "hostel") {
        hasHostel = true;
      } else if (bucket === "transport") {
        hasTransport = true;
        const route = routes[routeCursor % routes.length];
        const area = route.areas[routeCursor % route.areas.length];
        routeCursor++;
        transportRouteId = route.id;
        dropPoint = area.name;
        village = area.name;
        vanFee = Math.round((area.distanceKm || 0) * ratePerKm);
      }

      const info = insertStudent.run({
        rollNo: `${section}${i + 1}`,
        name: `${firstName} ${lastName}`,
        class: classId, section, school: SCHOOL, studentType,
        dob: dobForAge(AGE_BY_CLASS[classId], globalIndex),
        age: AGE_BY_CLASS[classId], gender: isMale ? "Male" : "Female",
        fatherName: `${fatherFirst} ${lastName}`, motherName: `${motherFirst} ${lastName}`,
        fatherPhone: `90000${phoneSuffix}`, motherPhone: `80000${phoneSuffix}`,
        admissionYear: "2025-26", dateOfAdmission: today, village,
        applicationFee: fee.application_fee, tuitionFee: fee.tuition_fee, schoolFee: fee.school_fee,
        vanFee, hostelFee: fee.hostel_fee, navodayaFee: fee.navodaya_fee, developmentFee: fee.development_fee,
        otherFee: fee.other_fee, admissionFee: fee.admission_fee, sportsFee: fee.sports_fee,
        examinationFee: fee.examination_fee, uniformFee: fee.uniform_fee,
        culturalActivitiesFee: fee.cultural_activities_fee, annualDayFee: fee.annual_day_fee, booksFee: fee.books_fee,
        hasTransport: hasTransport ? 1 : 0, hasHostel: hasHostel ? 1 : 0,
        transportRouteId, dropPoint,
        createdBy: ACTOR, createdAt: now,
      });
      const id = info.lastInsertRowid;
      updateStudentId.run(`STU-${String(id).padStart(5, "0")}`, id);

      summary[classId][bucket]++;
      summary[classId][studentType]++;
      globalIndex++;
    }
    }
  }
});
insertMany();

console.log("\n--- Per-class summary ---");
console.table(summary);
console.log(`\nTotal students inserted: ${globalIndex}`);

db.close();
console.log("\nDone.");
