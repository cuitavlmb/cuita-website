// One-off content update: adds the new branding/about/heroCaptions fields and
// applies the homepage display fixes (stat formatting/order, leadership title,
// two new institution cards, short school name in the footer) to the already-
// persisted system_settings.website_content row — source-level default changes
// alone don't touch it. Safe to re-run (every field is simply overwritten).
//   node scripts/update-content-v2.mjs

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

const row = db.prepare(`SELECT value FROM system_settings WHERE key = 'website_content'`).get();
if (!row) {
  console.log("No existing website_content row — nothing to update (next request will seed the new default).");
  db.close();
  process.exit(0);
}

const content = JSON.parse(row.value);

content.branding = {
  schoolName: "CUITA School",
  schoolShortName: "CUITA School",
  tagline: "Education is Key to Progress",
  establishedYear: "2024-25",
  headerAddress: "Address to be updated",
  footerLocation: "Taluk, District",
};

content.hero.stats = [
  { label: "Total Students", value: "461+" },
  { label: "Expert Faculty", value: "25" },
  { label: "Established", value: "2024-25" },
];

content.heroCaptions = [
  "CUITA School",
  "Excellence in Education",
  "Shaping the Future",
  "Learning Beyond Boundaries",
  "Growing Together",
];

content.aboutTitle = "About Our School";
content.aboutText =
  "CUITA School is committed to providing quality education to every child. Our experienced teachers and nurturing environment help students build strong foundations, develop good character, and grow toward a bright future.";

content.leadershipTitle = "School Administration";

const existingIds = new Set(content.institutions.map((inst) => inst.id));
const newInstitutions = [
  { id: "kindergarten", ageRange: "LKG & UKG", title: "Kindergarten", description: "Play-based learning for LKG and UKG that builds early literacy, numeracy, and social skills before Class 1." },
  { id: "navodaya", ageRange: "Class 5", title: "Navodaya Coaching", description: "Focused entrance-exam coaching for Class 5 students preparing for Jawahar Navodaya Vidyalaya selection." },
];
for (const inst of newInstitutions) {
  if (!existingIds.has(inst.id)) content.institutions.push(inst);
}

content.contact.footerTagline = "Education is Key to Progress — CUITA School. Committed to quality education for every child.";
content.contact.copyright = "© 2026 CUITA School, Taluk, District, Karnataka. All rights reserved.";

db.prepare(`UPDATE system_settings SET value = ? WHERE key = 'website_content'`).run(JSON.stringify(content));
console.log("system_settings.website_content: updated with branding, about, heroCaptions, and homepage display fixes.");

db.close();
console.log("Done.");
