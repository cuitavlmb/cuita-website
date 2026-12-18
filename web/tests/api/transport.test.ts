import { describe, it, expect, afterAll } from "vitest";
import { get, post, put, del } from "../helpers/api";
import { makeStudent, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";

const routes: number[] = [], villages: number[] = [];
let originalRate: string | undefined;
afterAll(async () => {
  cleanupTestData();
  for (const v of villages) await del(`/api/super-admin/villages/${v}`);
  for (const r of routes) await del(`/api/super-admin/routes/${r}`);
  if (originalRate !== undefined) await post("/api/super-admin/system-settings", { key: "transport_rate_per_km", value: originalRate });
});

async function newRoute(over: Record<string, unknown> = {}) {
  const r = await post("/api/super-admin/routes", { routeNo: uniq("RT"), routeName: "ZZ_TEST route", busNumber: "KA01AB1234", driverName: "ZZ_TEST Driver", driverPhone: "9876543210", totalSeats: 30, ...over });
  expect(r.status).toBe(200);
  routes.push(r.json.id);
  return r.json.id as number;
}
async function newVillage(distanceKm = 5) {
  const r = await post("/api/super-admin/villages", { name: uniq("Vil"), distanceKm });
  expect(r.status).toBe(200);
  villages.push(r.json.id);
  return r.json.id as number;
}

describe("API-TRN transport routes, villages, stops", () => {
  it("API-TRN-1 create route, appears in the list with 0 occupied seats, edit with history, delete", async () => {
    const id = await newRoute();
    const list = await get("/api/super-admin/routes");
    const row = list.json.routes.find((r: any) => r.id === id);
    expect(row).toMatchObject({ bus_number: "KA01AB1234", total_seats: 30, occupied_seats: 0 });
    expect(Array.isArray(row.edit_history)).toBe(true);
    const u = await put(`/api/super-admin/routes/${id}`, { routeNo: row.route_no, routeName: "Renamed", busNumber: "KA01AB1234", totalSeats: 40, changes: "Seats 30 -> 40", editedBy: "T" });
    expect(u.status).toBe(200);
    expect(one("SELECT route_name, total_seats FROM routes WHERE id = ?", id)).toEqual({ route_name: "Renamed", total_seats: 40 });
    expect(count("edit_history", "entity_type='route' AND entity_id = ?", id)).toBe(1);
    expect((await del(`/api/super-admin/routes/${id}`)).status).toBe(200);
    expect(count("routes", "id = ?", id)).toBe(0);
  });

  it("API-TRN-2 route number must be unique", async () => {
    const no = uniq("DUPRT");
    await newRoute({ routeNo: no });
    const dup = await post("/api/super-admin/routes", { routeNo: no, routeName: "x" });
    expect(dup.status).toBeGreaterThanOrEqual(400);
  });

  it("API-TRN-3 village: name and distance > 0 required, case-insensitive duplicates refused", async () => {
    expect((await post("/api/super-admin/villages", { name: "", distanceKm: 3 })).status).toBe(400);
    expect((await post("/api/super-admin/villages", { name: uniq("V0"), distanceKm: 0 })).status).toBe(400);
    expect((await post("/api/super-admin/villages", { name: uniq("Vneg"), distanceKm: -2 })).status).toBe(400);
    expect((await post("/api/super-admin/villages", { name: uniq("Vtxt"), distanceKm: "abc" })).status).toBe(400);
    const name = uniq("Same");
    const first = await post("/api/super-admin/villages", { name, distanceKm: 4 });
    villages.push(first.json.id);
    expect((await post("/api/super-admin/villages", { name: name.toLowerCase(), distanceKm: 4 })).status).toBe(400);
  });

  it("API-TRN-4 add a village as a stop; duplicate stop -> 400; unknown route/village -> 404; missing id -> 400", async () => {
    const route = await newRoute(), village = await newVillage();
    expect((await post(`/api/super-admin/routes/${route}/stops`, { villageId: village })).status).toBe(200);
    expect(count("route_villages", "route_id = ? AND village_id = ?", route, village)).toBe(1);
    expect((await post(`/api/super-admin/routes/${route}/stops`, { villageId: village })).status).toBe(400);
    expect((await post(`/api/super-admin/routes/99999999/stops`, { villageId: village })).status).toBe(404);
    expect((await post(`/api/super-admin/routes/${route}/stops`, { villageId: 99999999 })).status).toBe(404);
    expect((await post(`/api/super-admin/routes/${route}/stops`, {})).status).toBe(400);
  });

  it("API-TRN-5 a village is on one route only: adding it to another route moves it, and its students follow", async () => {
    const r1 = await newRoute({ busNumber: "KA01BUS1" }), r2 = await newRoute({ busNumber: "KA02BUS2" }), v = await newVillage();
    await post(`/api/super-admin/routes/${r1}/stops`, { villageId: v });
    const s = await makeStudent({ hasTransport: true, dropVillageId: v });
    expect(one("SELECT transport_route_id, drop_village_id FROM students WHERE id = ?", s.id)).toEqual({ transport_route_id: r1, drop_village_id: v });
    // preview of the move: where it is now and how many students would move
    const pre = await get(`/api/super-admin/routes/${r2}/stops?villageId=${v}`);
    expect(pre.status).toBe(200);
    expect(pre.json.currentRoutes.map((r: any) => r.id)).toEqual([r1]);
    expect(pre.json.students).toBe(1);
    expect((await get(`/api/super-admin/routes/${r2}/stops`)).status).toBe(400);
    const m = await post(`/api/super-admin/routes/${r2}/stops`, { villageId: v });
    expect(m.status).toBe(200);
    expect(m.json).toMatchObject({ movedStudents: 1, fromRouteIds: [r1] });
    const row = (await get("/api/super-admin/villages")).json.villages.find((x: any) => x.id === v);
    expect(String(row.route_ids)).toBe(String(r2));
    expect(one("SELECT transport_route_id FROM students WHERE id = ?", s.id).transport_route_id).toBe(r2);
  });

  it("API-TRN-12 the drop point decides the route: a route sent by the client is ignored; a village on no route is refused", async () => {
    const r1 = await newRoute(), r2 = await newRoute(), v = await newVillage(), lonely = await newVillage();
    await post(`/api/super-admin/routes/${r1}/stops`, { villageId: v });
    const vName = one("SELECT name FROM villages WHERE id = ?", v).name;
    const s = await makeStudent({ hasTransport: true, dropVillageId: v, transportRouteId: r2 });
    expect(one("SELECT transport_route_id, drop_point FROM students WHERE id = ?", s.id)).toEqual({ transport_route_id: r1, drop_point: vName });
    // an older app build sends only the drop point name
    const old = await makeStudent({ hasTransport: true, dropPoint: vName });
    expect(one("SELECT transport_route_id, drop_village_id FROM students WHERE id = ?", old.id)).toEqual({ transport_route_id: r1, drop_village_id: v });
    const bad = await post("/api/super-admin/students", { name: uniq("Stu"), class: "1", section: "A", fatherName: "F", motherName: "M", fatherPhone: "9000000001", dob: "2019-01-01", gender: "Male", hasTransport: true, dropVillageId: lonely });
    expect(bad.status).toBe(400);
    expect(bad.json.error).toMatch(/not a stop on any route/i);
  });

  it("API-TRN-13 renaming a village keeps its students' drop point, so the delete guard still sees them", async () => {
    const route = await newRoute(), v = await newVillage();
    await post(`/api/super-admin/routes/${route}/stops`, { villageId: v });
    const s = await makeStudent({ hasTransport: true, dropVillageId: v });
    const newName = uniq("Ren");
    expect((await put(`/api/super-admin/villages/${v}`, { name: newName })).status).toBe(200);
    expect(one("SELECT drop_point FROM students WHERE id = ?", s.id).drop_point).toBe(newName);
    expect((await del(`/api/super-admin/villages/${v}`)).status).toBe(400);
    expect((await del(`/api/super-admin/routes/${route}/stops/${v}`)).status).toBe(400);
  });

  it("API-TRN-6 rate per km changes the van fee of students on transport (distance x rate, rounded)", async () => {
    const before = await get("/api/super-admin/system-settings");
    originalRate = (before.json.settings?.transport_rate_per_km ?? before.json.transport_rate_per_km ?? "600").toString();
    const route = await newRoute(), village = await newVillage(2.5);
    await post(`/api/super-admin/routes/${route}/stops`, { villageId: village });
    const vName = one("SELECT name FROM villages WHERE id = ?", village).name;
    const s = await makeStudent({ hasTransport: true, transportRouteId: route, dropPoint: vName, vanFee: 1 });
    await post("/api/super-admin/system-settings", { key: "transport_rate_per_km", value: "700" });
    expect(one("SELECT van_fee FROM students WHERE id = ?", s.id).van_fee).toBe(1750);
  });

  it("API-TRN-7 changing a village's distance re-syncs van fee for assigned students", async () => {
    await post("/api/super-admin/system-settings", { key: "transport_rate_per_km", value: "600" });
    const route = await newRoute(), village = await newVillage(2);
    await post(`/api/super-admin/routes/${route}/stops`, { villageId: village });
    const vName = one("SELECT name FROM villages WHERE id = ?", village).name;
    const s = await makeStudent({ hasTransport: true, transportRouteId: route, dropPoint: vName, vanFee: 1200 });
    const r = await put(`/api/super-admin/villages/${village}`, { distanceKm: 3 });
    expect(r.status).toBe(200);
    expect(one("SELECT van_fee FROM students WHERE id = ?", s.id).van_fee).toBe(1800);
    expect((await put(`/api/super-admin/villages/${village}`, { distanceKm: 0 })).status).toBe(400);
    expect((await put(`/api/super-admin/villages/${village}`, { name: "  " })).status).toBe(400);
    expect((await put(`/api/super-admin/villages/99999999`, { name: "x" })).status).toBe(404);
  });

  it("API-TRN-8 occupied seats counts active transport students on the route", async () => {
    const route = await newRoute(), village = await newVillage();
    await post(`/api/super-admin/routes/${route}/stops`, { villageId: village });
    const vName = one("SELECT name FROM villages WHERE id = ?", village).name;
    await makeStudent({ hasTransport: true, transportRouteId: route, dropPoint: vName });
    await makeStudent({ hasTransport: true, transportRouteId: route, dropPoint: vName });
    const list = await get("/api/super-admin/routes");
    expect(list.json.routes.find((r: any) => r.id === route).occupied_seats).toBe(2);
  });

  it("API-TRN-9 a village with assigned students cannot be deleted", async () => {
    const route = await newRoute(), village = await newVillage();
    await post(`/api/super-admin/routes/${route}/stops`, { villageId: village });
    const vName = one("SELECT name FROM villages WHERE id = ?", village).name;
    await makeStudent({ hasTransport: true, transportRouteId: route, dropPoint: vName });
    const r = await del(`/api/super-admin/villages/${village}`);
    expect(r.status).toBe(400);
    expect(r.json.error).toMatch(/student\(s\) are assigned/);
  });

  it("API-TRN-10 removing a stop that has assigned students is blocked; an unused stop can be removed", async () => {
    const route = await newRoute(), used = await newVillage(), free = await newVillage();
    for (const v of [used, free]) await post(`/api/super-admin/routes/${route}/stops`, { villageId: v });
    const usedName = one("SELECT name FROM villages WHERE id = ?", used).name;
    await makeStudent({ hasTransport: true, transportRouteId: route, dropPoint: usedName });
    expect((await del(`/api/super-admin/routes/${route}/stops/${used}`)).status).toBe(400);
    expect((await del(`/api/super-admin/routes/${route}/stops/${free}`)).status).toBe(200);
    expect(count("route_villages", "route_id = ? AND village_id = ?", route, free)).toBe(0);
  });

  it("API-TRN-11 deleting a route that has students is refused with a clear message", async () => {
    const route = await newRoute();
    await makeStudent({ hasTransport: true, transportRouteId: route });
    const r = await del(`/api/super-admin/routes/${route}`);
    // Expected: 400/409 with a message. Today: raw 500 "FOREIGN KEY constraint failed".
    expect(r.status).toBeLessThan(500);
  });
});
