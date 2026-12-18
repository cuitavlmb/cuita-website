// One-off migration: replaces each class's subject list with the real data from
// the school's "Classes/Subjects" reference sheet. class_subjects has no foreign
// key from any other table (subject_marks references student_exam_marks, not
// class_subjects), so a full delete+reinsert per class cannot orphan historical
// exam records. navodaya had zero subject rows before this — first-time seed.
//
//   node scripts/fix-class-subjects.mjs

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

const k10Subjects = ["English","Cursive","Kannada","Hindi","Maths","Science","Social Science","Eng Grammer","Spo.English","Physical Education"];
const upperSubjects = ["English","Kannada","Maths","E V S","Mental Ability","G K","Kannada Grammer","English Grammer","Physical Education"];

const TARGET = {
  BBS: ["English","Phonics","Kannada","Hindi","Maths","E V S","Drawing","Craft"],
  LKG: ["English","Phonics","Kannada","Hindi","Maths","E V S","Drawing","Craft"],
  UKG: ["English","Phonics","Cursive","Kannada","Hindi","Maths","E V S","Drawing","Craft"],
  "1": k10Subjects,
  "2": k10Subjects,
  "3": k10Subjects,
  "4": ["English","Kannada","Maths","Science","G K","Kannada Grammer","English Grammer","Physical Education"],
  "5": upperSubjects,
  navodaya: upperSubjects,
};

const delStmt = db.prepare(`DELETE FROM class_subjects WHERE class_id=?`);
const insStmt = db.prepare(
  `INSERT INTO class_subjects (class_id, subject_name, max_marks, is_grade_subject, created_at) VALUES (?, ?, 100, 0, CURRENT_TIMESTAMP)`
);

for (const [classId, subjects] of Object.entries(TARGET)) {
  const removed = delStmt.run(classId).changes;
  for (const subject of subjects) insStmt.run(classId, subject);
  console.log(`${classId}: removed ${removed} old row(s), inserted ${subjects.length} new.`);
}

console.log("\n--- Final class_subjects ---");
const rows = db.prepare(`SELECT class_id, subject_name, max_marks, is_grade_subject FROM class_subjects ORDER BY class_id, id`).all();
const byClass = {};
for (const r of rows) (byClass[r.class_id] ??= []).push(r.subject_name);
for (const [classId, subjects] of Object.entries(byClass)) {
  console.log(`${classId}: ${subjects.join(", ")}`);
}

db.close();
console.log("\nDone.");
