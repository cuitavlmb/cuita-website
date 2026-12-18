// One-off migration: normalizes class_structure.sections to match the school's
// real Class/Section reference table (Pre Nursery/LKG/UKG/1-5 = A,B; Class 5 = A
// only; Navodaya = A only). Some currently-enrolled students sit in a section
// that isn't part of the target list (Pre Nursery's "BBS", Class 1 & 3's "C",
// Class 5's "B"/"C") — per the user's explicit choice, those students are moved
// into the nearest target section rather than left behind:
//   Pre Nursery "BBS" -> "A"   Class 1 "C" -> "B"
//   Class 3 "C" -> "B"         Class 5 "B"/"C" -> "A"
//
//   node scripts/fix-class-sections.mjs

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

const moves = [
  { class: "BBS", from: "BBS", to: "A" },
  { class: "1",   from: "C",   to: "B" },
  { class: "3",   from: "C",   to: "B" },
  { class: "5",   from: "B",   to: "A" },
  { class: "5",   from: "C",   to: "A" },
];
const moveStmt = db.prepare(`UPDATE students SET section=@to WHERE class=@class AND section=@from`);
console.log("Moving students into target sections:");
for (const m of moves) {
  const info = moveStmt.run(m);
  console.log(`  ${m.class} "${m.from}" -> "${m.to}": ${info.changes} student(s)`);
}

// The BBS homeroom-teacher assignment pointed at the old "BBS" section — follow
// the students to "A" so it isn't left dangling on a section that no longer exists.
const teacherMove = db.prepare(`UPDATE class_teacher SET section='A' WHERE class_id='BBS' AND section='BBS'`).run();
console.log(`\nUpdated ${teacherMove.changes} class_teacher homeroom assignment(s) (BBS "BBS" -> "A").`);

const TARGET_SECTIONS = {
  BBS: ["A", "B"],
  LKG: ["A", "B"],
  UKG: ["A", "B"],
  "1": ["A", "B"],
  "2": ["A", "B"],
  "3": ["A", "B"],
  "4": ["A", "B"],
  "5": ["A"],
  navodaya: ["A"],
};
const sectionsStmt = db.prepare(`UPDATE class_structure SET sections=@sections WHERE id=@id`);
console.log("\nUpdating class_structure.sections:");
for (const [id, sections] of Object.entries(TARGET_SECTIONS)) {
  const info = sectionsStmt.run({ id, sections: JSON.stringify(sections) });
  console.log(`  ${id}: ${JSON.stringify(sections)} (${info.changes ? "updated" : "no matching row"})`);
}

console.log("\n--- Final class_structure ---");
console.table(db.prepare(`SELECT id, name, sections FROM class_structure ORDER BY sort_order, id`).all());

console.log("\n--- Students per class/section (after move) ---");
console.table(db.prepare(`SELECT class, section, COUNT(*) n FROM students GROUP BY class, section ORDER BY class, section`).all());

db.close();
console.log("\nDone.");
