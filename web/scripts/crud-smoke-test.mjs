// End-to-end CRUD smoke test against a running dev server, exercising the write
// paths that matter most after the Postgres -> SQLite migration: create/edit a
// student (custom fees + fee_edits JSON column), record a fee payment, mark
// attendance, and enter exam marks — then verifies every read-back shape and
// cleans up all test data it created.
//
// Usage: node scripts/crud-smoke-test.mjs [baseUrl]  (assumes npm run dev is running)

import Database from "better-sqlite3";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] || "http://localhost:3000";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let failures = 0;
function check(label, cond, detail) {
  if (cond) {
    console.log(`OK    ${label}`);
  } else {
    console.log(`FAIL  ${label}${detail ? " -> " + detail : ""}`);
    failures++;
  }
}

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON response, leave null */ }
  return { status: res.status, ok: res.ok, json, text };
}

console.log(`Running CRUD smoke test against ${BASE}\n`);

// 1. Find a real class/section/school to attach the test student to.
const classesRes = await api("GET", "/api/super-admin/students");
check("GET /api/super-admin/students", classesRes.ok && Array.isArray(classesRes.json?.students), classesRes.text?.slice(0, 200));
const sample = classesRes.json?.students?.[0];
if (!sample) {
  console.log("No existing student found to borrow class/section/school from — aborting.");
  process.exit(1);
}
const { class: testClass, section: testSection, school: testSchool } = sample;
console.log(`Using class=${testClass} section=${testSection} school=${testSchool}\n`);

// 2. Create a test student.
const createRes = await api("POST", "/api/super-admin/students", {
  name: "ZZ_SMOKETEST Student",
  class: testClass,
  section: testSection,
  school: testSchool,
  studentType: "Regular",
  fatherName: "ZZ Test Father",
  motherName: "ZZ Test Mother",
  tuitionFee: 1000,
  tuitionFeeDiscount: 100,
});
check("POST /api/super-admin/students (create)", createRes.ok && createRes.json?.id, createRes.text?.slice(0, 300));
const studentId = createRes.json?.id;
if (!studentId) { console.log("Could not create test student — aborting further tests."); process.exit(1); }

// 3. Read it back — verify arrays are real arrays, not JSON strings.
let getRes = await api("GET", `/api/super-admin/students/${studentId}`);
check("GET student after create", getRes.ok && getRes.json?.student, getRes.text?.slice(0, 300));
check("  custom_fees is array", Array.isArray(getRes.json?.student?.custom_fees), JSON.stringify(getRes.json?.student?.custom_fees));
check("  fee_edits is array", Array.isArray(getRes.json?.student?.fee_edits), JSON.stringify(getRes.json?.student?.fee_edits));
check("  tuition_fee correct", getRes.json?.student?.tuition_fee === 1000, String(getRes.json?.student?.tuition_fee));

// 4. Edit: add a custom fee + a fee_edits entry, change name.
const putRes = await api("PUT", `/api/super-admin/students/${studentId}`, {
  name: "ZZ_SMOKETEST Student Edited",
  class: testClass, section: testSection, school: testSchool, studentType: "Regular",
  dob: "2010-01-01",
  tuitionFee: 1200, tuitionFeeDiscount: 100,
  customFees: [{ id: "zz-cf-1", name: "Lab Fee", amount: 200, discount: 0 }],
  feeEdits: [{ field: "Tuition Fee", oldValue: 1000, newValue: 1200, reason: "smoke test", time: new Date().toISOString(), editedBy: "smoke-test" }],
  changes: "Smoke test edit",
});
check("PUT student (edit)", putRes.ok, putRes.text?.slice(0, 300));

getRes = await api("GET", `/api/super-admin/students/${studentId}`);
check("  name updated", getRes.json?.student?.name === "ZZ_SMOKETEST Student Edited", getRes.json?.student?.name);
check("  custom_fees has 1 entry, parsed", Array.isArray(getRes.json?.student?.custom_fees) && getRes.json.student.custom_fees.length === 1, JSON.stringify(getRes.json?.student?.custom_fees));
check("  fee_edits has 1 entry, parsed", Array.isArray(getRes.json?.student?.fee_edits) && getRes.json.student.fee_edits.length === 1, JSON.stringify(getRes.json?.student?.fee_edits));
check("  edit_history has entry, parsed", Array.isArray(getRes.json?.student?.edit_history) && getRes.json.student.edit_history.length >= 1, JSON.stringify(getRes.json?.student?.edit_history));

// 5. Also verify it shows correctly in the list endpoint (separate code path).
const listRes = await api("GET", "/api/super-admin/students");
const inList = listRes.json?.students?.find((s) => s.id === studentId);
check("student appears in list with parsed fee_edits", Array.isArray(inList?.fee_edits), JSON.stringify(inList?.fee_edits));
check("student appears in list with parsed custom_fees", Array.isArray(inList?.custom_fees), JSON.stringify(inList?.custom_fees));

// 6. Record a fee payment.
const feeRes = await api("POST", "/api/super-admin/fee-collections", {
  studentId, studentName: "ZZ_SMOKETEST Student Edited", class: testClass, section: testSection, school: testSchool,
  amount: 500, fbTuitionFee: 500, paymentMode: "Cash", collectedBy: "smoke-test",
});
check("POST fee-collections", feeRes.ok && feeRes.json?.id, feeRes.text?.slice(0, 300));
const feeCollectionId = feeRes.json?.id;

const feeListRes = await api("GET", `/api/super-admin/fee-collections?student_id=${studentId}`);
check("GET fee-collections for student", feeListRes.ok && feeListRes.json?.feeCollections?.length === 1, JSON.stringify(feeListRes.json));

// 7. Mark attendance for the test student's class/section.
const today = new Date().toISOString().split("T")[0];
const attRes = await api("POST", "/api/super-admin/attendance", {
  date: today, classId: testClass, section: testSection, markedBy: "smoke-test",
  entries: [{ studentId, status: "Present" }],
});
check("POST attendance", attRes.ok && attRes.json?.id, attRes.text?.slice(0, 300));

const attGetRes = await api("GET", `/api/super-admin/attendance?class=${encodeURIComponent(testClass)}&section=${encodeURIComponent(testSection)}&date=${today}`);
check("GET attendance, entries parsed array", Array.isArray(attGetRes.json?.records?.[0]?.entries), JSON.stringify(attGetRes.json?.records?.[0]?.entries));
const hasOurEntry = attGetRes.json?.records?.[0]?.entries?.some((e) => String(e.student_id ?? e.studentId) === String(studentId));
check("  our student's attendance entry present", !!hasOurEntry, JSON.stringify(attGetRes.json?.records?.[0]?.entries));

// 8. Enter exam marks.
const examRes = await api("POST", "/api/super-admin/exam-marks", {
  studentId, examType: "Unit Test 1", classId: testClass, section: testSection,
  subjectMarks: [{ subject: "Maths", maxMarks: 100, obtainedMarks: 88 }],
  createdBy: "smoke-test",
});
check("POST exam-marks", examRes.ok && examRes.json?.id, examRes.text?.slice(0, 300));

const examGetRes = await api("GET", `/api/super-admin/exam-marks?student_id=${studentId}`);
check("GET exam-marks, subject_marks parsed array", Array.isArray(examGetRes.json?.examMarks?.[0]?.subject_marks), JSON.stringify(examGetRes.json?.examMarks?.[0]?.subject_marks));

// 9. Cleanup — the DELETE route only removes student_custom_fees/fee_collections/
// edit_history (cascading from the student row); attendance_entries and
// student_exam_marks/subject_marks have no FK-cascade or dedicated delete endpoint,
// so (same as the original Postgres app, which always enforces FKs too) the student
// row can't be deleted while those rows still reference it. Clear those directly
// first, then deactivate + permanently delete via the real API.
try {
  const dbPath = process.env.SQLITE_DB_PATH
    ? path.resolve(__dirname, "..", process.env.SQLITE_DB_PATH)
    : path.join(__dirname, "..", "data", "school.db");
  const db = new Database(dbPath);
  db.prepare(`DELETE FROM subject_marks WHERE exam_mark_id IN (SELECT id FROM student_exam_marks WHERE student_id=?)`).run(studentId);
  db.prepare(`DELETE FROM student_exam_marks WHERE student_id=?`).run(studentId);
  db.prepare(`DELETE FROM attendance_entries WHERE student_id=?`).run(studentId);
  db.close();
  console.log("OK    direct cleanup of attendance_entries/student_exam_marks/subject_marks");
} catch (e) {
  console.log("WARN  direct cleanup failed:", e.message);
}

const patchRes = await api("PATCH", `/api/super-admin/students/${studentId}`, { isActive: false, editedBy: "smoke-test" });
check("PATCH student inactive (pre-delete)", patchRes.ok, patchRes.text?.slice(0, 200));
const delRes = await api("DELETE", `/api/super-admin/students/${studentId}`);
check("DELETE student (cleanup)", delRes.ok, delRes.text?.slice(0, 200));

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
process.exit(failures > 0 ? 1 : 0);
