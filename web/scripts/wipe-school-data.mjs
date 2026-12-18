// Wipes students, teachers, staff, routes, expenditure, fee collections,
// all edit history, reminders, events, timetables and marks.
// KEEPS: villages, exam_types (default exams), class/fee structure, settings, super admin login.
//
//   node scripts/wipe-school-data.mjs          -> dry run (counts only)
//   node scripts/wipe-school-data.mjs --yes    -> backup + delete
//
// Stop the web app before running.

import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : path.join(__dirname, "..", "data", "school.db");
const EXECUTE = process.argv.includes("--yes");

// Children first, parents last.
const TABLES = [
  // marks
  "parent_subject_marks", "parent_exam_marks", "subject_marks",
  "student_exam_marks", "student_report_extras",
  // timetables
  "exam_timetable_entries", "exam_timetables",
  // events
  "school_events",
  // reminders
  "staff_notifications", "expense_reminders",
  // money
  "fee_collections", "salary_payments", "expenditure_records",
  // all edit history
  "edit_history", "student_fee_edits", "fee_structure_history",
  // student dependents
  "attendance_entries", "attendance_records", "student_custom_fees",
  "parent_messages", "homework", "parent_logins", "mobile_sessions",
  "device_tokens", "notifications", "auth_revocations",
  // teacher / staff dependents
  "teacher_attendance", "staff_attendance", "leave_applications",
  "class_teacher", "teacher_classes", "teacher_subjects",
  "teacher_logins", "admin_logins",
  // core
  "students", "teachers", "staff", "route_villages", "routes",
];

if (!fs.existsSync(DB_PATH)) { console.error("DB not found:", DB_PATH); process.exit(1); }

if (EXECUTE) {
  const backup = `${DB_PATH}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  fs.copyFileSync(DB_PATH, backup);
  console.log("Backup:", backup);
}

const db = new Database(DB_PATH);
db.pragma("foreign_keys = ON");

const exists = (t) =>
  !!db.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name=?`).get(t);

const present = TABLES.filter(exists);
const counts = {};
for (const t of present) counts[t] = db.prepare(`SELECT COUNT(*) c FROM "${t}"`).get().c;

console.log(EXECUTE ? "Deleting:" : "DRY RUN - would delete:");
console.table(counts);

const keep = ["villages", "exam_types"].filter(exists);
for (const t of keep) console.log(`KEEP ${t}:`, db.prepare(`SELECT COUNT(*) c FROM "${t}"`).get().c, "rows");

if (!EXECUTE) { console.log("\nRe-run with --yes to apply."); process.exit(0); }

db.transaction(() => {
  for (const t of present) {
    db.prepare(`DELETE FROM "${t}"`).run();
    if (exists("sqlite_sequence")) db.prepare(`DELETE FROM sqlite_sequence WHERE name=?`).run(t);
  }
  // villages stay; just make sure no dangling legacy route link
  if (exists("villages")) {
    try { db.prepare(`UPDATE villages SET route_id = NULL`).run(); } catch {}
  }
})();

const fk = db.pragma("foreign_key_check");
if (fk.length) console.warn("FK problems:", fk);

db.pragma("wal_checkpoint(TRUNCATE)");
db.exec("VACUUM");
console.log("Done.");
