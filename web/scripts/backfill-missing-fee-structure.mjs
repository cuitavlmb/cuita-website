// Re-runnable fix for the class_fee_structure table being accidentally emptied,
// or for a class that predates the Classes admin tab's auto-seeding (added in
// /api/super-admin/classes POST). Recreates every school x class x student-type
// row with every fee field = 0 — fill in the real amounts afterward via Fee
// Structure Management. Safe to run more than once (ON CONFLICT DO NOTHING),
// and safe to run against a table that already has some/all rows.
//
// Schools and classes are read live from the schools / class_structure tables
// (not a hardcoded list), so this stays correct as either changes — no edits
// needed here when a school or class is added.
//
// Connects to whichever DB the environment points at (same env var db.ts uses),
// so running this locally fixes the local file and running it in prod fixes prod:
//   node scripts/backfill-missing-fee-structure.mjs
//   SQLITE_DB_PATH=/path/to/prod/school.db node scripts/backfill-missing-fee-structure.mjs

import Database from "better-sqlite3";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DB_PATH = path.isAbsolute(process.env.SQLITE_DB_PATH || "")
  ? process.env.SQLITE_DB_PATH
  : path.join(__dirname, "..", process.env.SQLITE_DB_PATH || "./data/school.db");

const STUDENT_TYPES = ["Regular", "New Admission"];

function slug(s) {
  return s.replace(/\s+/g, "_");
}

console.log(`Using DB: ${DB_PATH}`);
const db = new Database(DB_PATH);
const now = new Date().toISOString();

const schools = db.prepare(`SELECT name FROM schools`).all().map((r) => r.name);
const classes = db.prepare(`SELECT id FROM class_structure`).all().map((r) => r.id);

const rows = [];
for (const school of schools) {
  for (const cls of classes) {
    for (const stype of STUDENT_TYPES) {
      rows.push({
        id: slug(`${school}__${cls}__${stype}`),
        school, class: cls, section: "", studentType: stype,
      });
    }
  }
}

const stmt = db.prepare(`
  INSERT INTO class_fee_structure
    (id, school, class, section, student_type,
     application_fee, tuition_fee, school_fee,
     hostel_monthly_rate, hostel_months, navodaya_fee, development_fee,
     admission_fee, sports_fee, examination_fee, uniform_fee,
     cultural_activities_fee, annual_day_fee, books_fee, other_fee, hostel_fee,
     last_updated_by, last_updated_at)
  VALUES (@id, @school, @class, @section, @studentType, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'Super Admin', @now)
  ON CONFLICT (school, class, student_type, section) DO NOTHING
`);

let inserted = 0;
for (const row of rows) {
  const info = stmt.run({ ...row, now });
  if (info.changes > 0) {
    inserted++;
    console.log(`inserted: ${row.id}`);
  }
}

console.log(`Done. ${inserted}/${rows.length} row(s) newly inserted (rest already existed) across ${schools.length} school(s) x ${classes.length} class(es).`);
db.close();
