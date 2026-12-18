// Turns the copied Jnana Dweepa project into CUITA School: every name, address, phone, email, leader, web address and
// app id, in the code, the printed documents (receipts, report cards, hall tickets, certificates), the tests and the
// phone app, and (with --db) in the copied database. Safe to run again: once renamed, nothing matches any more.
//   node scripts/rebrand-cuita.mjs            files only
//   node scripts/rebrand-cuita.mjs --db       files and web/data/school.db (backed up first)
// To change the CUITA placeholders later, edit the right-hand side below (and web/src/config/school.config.ts).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(__dirname, "..");
const ROOT = path.join(WEB, "..");

// Longest first: the full name and address go before the single words they contain.
export const REPLACE = [
  // addresses
  ["Near Lakshmi Venkateshwara Kalyana Mantapa, Chikkajogi Halli - 583126, Kudligi Tq, Vijayanagara Dist, Karnataka", "Address to be updated"],
  ["Near Lakshmi Venkateshwara Kalyana Mantapa\\nChikkajogi Halli - 583126\\nKudligi Tq, Vijayanagara Dist, Karnataka", "Address to be updated"],
  ["Near Lakshmi Venkateshwara Kalyana Mantapa\nChikkajogi Halli - 583126\nKudligi Tq, Vijayanagara Dist, Karnataka", "Address to be updated"],
  ["Chikka Jogi halli - 583126, Kudligi Tq, Vijayanagara Dist", "Address to be updated"],
  ["Chikkajogi Halli, Kudligi, Vijayanagara, Karnataka – 583126", "Address to be updated"],
  ["Chikkajogi Halli, Kudligi, Vijayanagara, Karnataka", "Address to be updated"],
  ["Near Lakshmi Venkateshwara Kalyana Mantapa", "Address to be updated"],
  // names
  ["Jnana Dweepa English Medium Pre Primary/Lower Primary School", "CUITA School"],
  ["Jnana Dweepa English Medium School", "CUITA School"],
  ["JNANA DWEEPA E.M.L.P. SCHOOL", "CUITA SCHOOL"],
  ["JNANA DWEEPA ENGLISH MEDIUM", "CUITA SCHOOL"],
  ["JNANA SARASWATHI CHARITABLE TRUST (R)", "CUITA EDUCATIONAL TRUST"],
  ["vaibhavaschool@upi (Jnana Dweepa School)", "CUITA School UPI (to be updated)"],
  ["vaibhavagroup@ybl (Group Account)", "Group UPI (to be updated)"],
  ["Jnana Dweepa E-world", "CUITA School"],
  ["Jnana Dweepa School", "CUITA School"],
  ["Jnana Dweepa", "CUITA"],
  ["JNANA DWEEPA", "CUITA"],
  ["Jnana_Dweepa", "CUITA_School"],
  ["JnanaDweepa", "CuitaSchool"],
  // web addresses and ids
  ["jnanadweepaeworldcjhalli.in", "cuitaschool.com"],
  ["jnanadweepaschool.in", "cuitaschool.com"],
  ["com.jnanadweepa.jnana_dweepa_parent", "com.cuita.school"],
  ["com.jnanadweepa.eworld", "com.cuita.school"],
  ["com/jnanadweepa/jnana_dweepa_parent", "com/cuita/school"],
  ["jnana_dweepa_parent", "cuita_school"],
  ["com.jnanadweepa", "com.cuita"],
  ["jnana-dweepa", "cuita-school"],
  ["jnanadweepa", "cuitaschool"],
  ["jnana2025.s@gmail.com", "cuita.vlmb@gmail.com"],
  // phones (CUITA's number for now)
  ["9108811162, 9035804077", "9110258028"],
  ["9108811162", "9110258028"],
  ["9035804077", "9110258028"],
  ["9035055555", "9110258028"],
  // leaders
  ["K V Ravindranath Babu", "To be updated"],
  ["K R Satya Narayana", "To be updated"],
  ["Madhusudhan R Kalmadi", "To be updated"],
  ["Nagarjun Naik K", "To be updated"],
  ["NAGARJUN NAIK K", "TO BE UPDATED"],
  // Kannada
  ["ಜ್ಞಾನ ದ್ವೀಪ ಇಂಗ್ಲಿಷ್ ಮಾಧ್ಯಮ ಶಾಲೆ", "ಕ್ಯುಟಾ ಶಾಲೆ"],
  ["ಜ್ಞಾನ ದ್ವೀಪ", "ಕ್ಯುಟಾ"],
  ["ಚಿಕ್ಕಜೋಗಿಹಳ್ಳಿ", "ಊರು"],
  ["ಚಿಕ್ಕಜೋಗಿ", "ಊರು"],
  ["ಕೂಡ್ಲಿಗಿ", "ತಾಲೂಕು"],
  ["ವಿಜಯನಗರ", "ಜಿಲ್ಲೆ"],
  // places left on their own (printed address parts)
  ["CHIKKAJOGIHALLI", "TOWN"],
  ["Chikkajogi Halli", "Town"],
  ["Chikka Jogi halli", "Town"],
  ["Chikkajogihalli", "Town"],
  ["KUDLIGI", "TALUK"],
  ["Kudligi", "Taluk"],
  ["VIJAYANAGARA", "DISTRICT"],
  ["Vijayanagara", "District"],
  ["583126", "000000"],
  ["kudligi", "taluk"],
  ["vijayanagara", "district"],
];

export function rebrandText(s) {
  let out = s;
  for (const [from, to] of REPLACE) if (out.includes(from)) out = out.split(from).join(to);
  return out;
}

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "build", ".dart_tool", "data", "reports", ".tmp", ".gradle"]);
const TEXT = /\.(tsx?|mjs|cjs|js|json|html|css|md|txt|dart|ya?ml|kts|kt|xml|gradle|properties|ps1|sh|iml|env|example|svg)$/i;
const THIS = fileURLToPath(import.meta.url);

function walk(dir, files = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p, files); }
    else if (TEXT.test(e.name) || e.name.startsWith(".env")) files.push(p);
  }
  return files;
}

function rebrandFiles() {
  let changed = 0;
  for (const f of walk(ROOT)) {
    if (f === THIS) continue;
    const s = fs.readFileSync(f, "utf8");
    const t = rebrandText(s);
    if (t !== s) { fs.writeFileSync(f, t); changed++; }
  }
  console.log(`files changed: ${changed}`);
}

async function rebrandDb() {
  const DB = path.join(WEB, "data", "school.db");
  if (!fs.existsSync(DB)) return console.log("no database, skipped");
  fs.copyFileSync(DB, `${DB}.before-cuita-${Date.now()}`);
  const { default: Database } = await import("better-sqlite3");
  const db = new Database(DB);
  db.pragma("foreign_keys = OFF");
  let rows = 0;
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(r => r.name);
  db.transaction(() => {
    for (const t of tables) {
      const cols = db.prepare(`PRAGMA table_info("${t}")`).all();
      const pk = cols.some(c => c.pk) ? null : "rowid";
      const textCols = cols.map(c => c.name);
      for (const c of textCols) {
        const hits = db.prepare(`SELECT rowid AS rid, "${c}" AS v FROM "${t}" WHERE typeof("${c}") = 'text'`).all();
        for (const h of hits) {
          const v = rebrandText(h.v);
          if (v !== h.v) { db.prepare(`UPDATE "${t}" SET "${c}" = ? WHERE rowid = ?`).run(v, h.rid); rows++; }
        }
      }
      void pk;
    }
  })();
  db.pragma("foreign_keys = ON");
  const bad = db.pragma("foreign_key_check");
  console.log(`database values changed: ${rows}; foreign key problems: ${bad.length}`);
  db.close();
}

rebrandFiles();
if (process.argv.includes("--db")) await rebrandDb();
