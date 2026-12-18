// Removes the sample report-card data added for Class 1-A: every exam-marks sheet, report-card grade row
// and exam timetable tagged "Sample Data". Nothing else is touched.
//
// Usage (from the web folder, with the dev server stopped or running):  node scripts/remove-sample-data.mjs
import Database from "better-sqlite3";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const db = new Database(path.join(here, "..", "data", "school.db"));
const TAG = "Sample Data";

const run = db.transaction(() => {
  const sheets = db.prepare(`SELECT id FROM student_exam_marks WHERE created_by = ?`).all(TAG).map(r => r.id);
  let subjectRows = 0;
  for (const id of sheets) subjectRows += db.prepare(`DELETE FROM subject_marks WHERE exam_mark_id = ?`).run(id).changes;
  const marks = db.prepare(`DELETE FROM student_exam_marks WHERE created_by = ?`).run(TAG).changes;
  let extras = 0;
  try { extras = db.prepare(`DELETE FROM student_report_extras WHERE updated_by = ?`).run(TAG).changes; } catch { /* table not created yet */ }
  const tts = db.prepare(`SELECT id FROM exam_timetables WHERE created_by = ?`).all(TAG).map(r => r.id);
  for (const id of tts) db.prepare(`DELETE FROM exam_timetable_entries WHERE exam_timetable_id = ?`).run(id);
  const timetables = db.prepare(`DELETE FROM exam_timetables WHERE created_by = ?`).run(TAG).changes;
  return { marks, subjectRows, extras, timetables };
});

const r = run();
console.log(`Removed ${r.marks} exam sheets (${r.subjectRows} subject rows) and ${r.extras} report-card grade rows and ${r.timetables} exam timetables tagged "${TAG}".`);
db.close();
