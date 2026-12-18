// One-off migration: replaces the 5 placeholder transport routes with the 7
// real routes/villages/distances from the school's reference spreadsheet, and
// seeds the new distance-based transport_rate_per_km setting (₹600/km, as
// confirmed against the sheet). Van fee is now distance × this rate — no more
// per-route/stop/class fee entry (route_fee_by_class / route_stop_fee retired).
//   node scripts/seed-transport-routes.mjs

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
const RATE = 600;
const SCHOOL = "CUITA School";
const now = new Date().toISOString().split("T")[0];

const ROUTES = [
  { routeNo: "J1-RO1", areas: [
    { name: "MEGALA KARNARA HATTI", distanceKm: 11 },
    { name: "OBALAPURA", distanceKm: 11 },
    { name: "HURLIHALU", distanceKm: 7 },
    { name: "KORACHARA HATTI", distanceKm: 10 },
    { name: "MYASARA HATTI", distanceKm: 10 },
    { name: "OBALASHETTI HALLI", distanceKm: 8 },
    { name: "GUNDUMUNUGU", distanceKm: 3 },
  ]},
  { routeNo: "J1-RO2", areas: [
    { name: "MAKANADAKU", distanceKm: 4 },
    { name: "NELABOMMANA HALLI", distanceKm: 7 },
    { name: "KADAKOLLA", distanceKm: 8 },
    { name: "MADLAKANA HALLI", distanceKm: 10 },
    { name: "KENCHOBANA HALLI", distanceKm: 12.5 },
    { name: "CHIKKOBANA HALLI", distanceKm: 15 },
    { name: "ULLANA HALLI", distanceKm: 16.5 },
    { name: "BANAVIKALLU", distanceKm: 17 },
    { name: "M B IYYANAHALLI", distanceKm: 4 },
    { name: "HAMPAKANA HALLI", distanceKm: 3 },
  ]},
  { routeNo: "J2-RO1", areas: [
    { name: "KHANA HOSAHALLI", distanceKm: 12 },
    { name: "BHISHNALLI", distanceKm: 5 },
    { name: "C J HALLITANDA MAIN ROAD", distanceKm: 1.5 },
  ]},
  { routeNo: "J2-RO2", areas: [
    { name: "C J HALLI TANDA INTERIOUR", distanceKm: 2 },
  ]},
  { routeNo: "J3-RO1", areas: [
    { name: "C J HALLI (N T B COLONY)", distanceKm: 1 },
    { name: "KURIHATTI (HOSAURU)", distanceKm: 2.4 },
    { name: "KURIHATTI", distanceKm: 2.8 },
  ]},
  { routeNo: "J3-RO2", areas: [
    { name: "SIDDAPURA GOLLARA HATTI", distanceKm: 4.3 },
    { name: "SIDDAPURA VADDARA HATTI", distanceKm: 4.1 },
    { name: "SIDDAPURA", distanceKm: 4 },
  ]},
  { routeNo: "J4-RO1", areas: [
    { name: "YERNA LINGANA HALLI", distanceKm: 11 },
    { name: "TIMMANAHALLI", distanceKm: 18 },
    { name: "A C HALLI", distanceKm: 10 },
    { name: "A C HALLI TANDA", distanceKm: 11 },
    { name: "SIDEGALLU", distanceKm: 16 },
    { name: "BELLIGATTA", distanceKm: 14 },
    { name: "NARASIMHA GIRI", distanceKm: 12 },
    { name: "HULIKUNTE", distanceKm: 9 },
    { name: "HOSA HATTI", distanceKm: 10 },
    { name: "KARADIHALLI", distanceKm: 6 },
    { name: "BHEEMASAMUDRA", distanceKm: 4 },
  ]},
];

db.prepare(`INSERT INTO system_settings (key, value) VALUES ('transport_rate_per_km', ?) ON CONFLICT (key) DO UPDATE SET value=excluded.value`).run(String(RATE));
console.log(`transport_rate_per_km set to ${RATE}`);

const oldRouteIds = db.prepare(`SELECT id FROM routes`).all().map((r) => r.id);
console.log(`Existing routes to remove: ${oldRouteIds.join(", ") || "(none)"}`);

const affectedStudents = db.prepare(
  `SELECT id, name, class, transport_route_id, drop_point FROM students WHERE has_transport=1 AND transport_route_id IN (${oldRouteIds.map(() => "?").join(",") || "NULL"})`
).all(...oldRouteIds);

if (affectedStudents.length > 0) {
  console.log(`\n${affectedStudents.length} student(s) currently assigned to a route being removed — their old drop point doesn't exist in the new real route data, so it can't be safely guessed. Clearing their route/drop-point/van fee; an admin needs to reassign them to a real village:`);
  const clear = db.prepare(`UPDATE students SET transport_route_id=NULL, drop_point='', van_fee=0 WHERE id=?`);
  for (const s of affectedStudents) {
    clear.run(s.id);
    console.log(`  - #${s.id} ${s.name} (Class ${s.class}) — was route ${s.transport_route_id}, drop point "${s.drop_point}"`);
  }
}

if (oldRouteIds.length > 0) {
  db.prepare(`DELETE FROM route_fee_by_class WHERE route_id IN (${oldRouteIds.map(() => "?").join(",")})`).run(...oldRouteIds);
  db.prepare(`DELETE FROM route_stop_fee WHERE route_id IN (${oldRouteIds.map(() => "?").join(",")})`).run(...oldRouteIds);
  db.prepare(`DELETE FROM routes WHERE id IN (${oldRouteIds.map(() => "?").join(",")})`).run(...oldRouteIds);
}

const insertRoute = db.prepare(`
  INSERT INTO routes (route_no, route_name, bus_number, driver_name, driver_phone, driver_salary, total_seats, monthly_fee, areas, school, created_by, created_at, last_edited_by, last_edited_at)
  VALUES (@routeNo, @routeNo, '', '', '', 0, 0, 0, @areas, @school, 'System', @now, 'System', @now)
`);
for (const r of ROUTES) {
  insertRoute.run({ routeNo: r.routeNo, areas: JSON.stringify(r.areas), school: SCHOOL, now });
}
console.log(`\nInserted ${ROUTES.length} routes.`);

const newRoutes = db.prepare(`SELECT id, route_no, route_name, areas FROM routes ORDER BY route_no`).all();
console.log("\nroutes now:");
newRoutes.forEach((r) => {
  const areas = JSON.parse(r.areas);
  console.log(` - ${r.route_no}: ${areas.length} villages`);
});

db.close();
console.log("\nDone. Bus number / driver fields were left blank — fill those in via Transport Management when ready.");
