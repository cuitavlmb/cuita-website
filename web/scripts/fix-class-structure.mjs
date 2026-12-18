// One-off fix for the live DB: adds class_structure.sort_order, relabels BBS
// as "Pre Nursery", and seeds the missing Navodaya class — same changes as
// the idempotent block added to src/lib/migrate.ts, applied directly since
// source changes alone don't touch rows already written to this DB.
//   node scripts/fix-class-structure.mjs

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

function run(sql, params = []) {
  try {
    db.prepare(sql).run(...params);
    console.log("OK:", sql.split("\n")[0].trim());
  } catch (e) {
    console.log("Skipped (already applied):", sql.split("\n")[0].trim(), "-", e.message);
  }
}

run(`ALTER TABLE class_structure ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`);

const order = { BBS: 0, LKG: 1, UKG: 2, "1": 3, "2": 4, "3": 5, "4": 6, "5": 7 };
for (const [id, sortOrder] of Object.entries(order)) {
  run(`UPDATE class_structure SET sort_order=? WHERE id=?`, [sortOrder, id]);
}

run(`UPDATE class_structure SET name='Pre Nursery' WHERE id='BBS'`);
run(`INSERT INTO class_structure (id, name, sections, sort_order) VALUES ('navodaya','Navodaya','["A"]',8) ON CONFLICT (id) DO NOTHING`);

const rows = db.prepare(`SELECT id, name, sections, sort_order FROM class_structure ORDER BY sort_order, id`).all();
console.log("\nclass_structure now:");
rows.forEach((r) => console.log(` - ${r.id}: ${r.name} sections=${r.sections} sort_order=${r.sort_order}`));

db.close();
console.log("\nDone.");
