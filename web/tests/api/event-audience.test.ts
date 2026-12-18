// EVA: who sees an event. "All" (no classes picked) = every parent, as before. Picked classes = every teacher and
// accountant, but only parents whose child is in one of those class-sections (web portal and the parent app).
// Teachers/Staff only (audienceType "staff") = every teacher and accountant, and no parent at all.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { get, post, put, del, bearer, withCookie } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";
import { mint, parentSession, teacherSession, accountantSession } from "../helpers/session";

const events: number[] = [];
let parent1A: string, parent2B: string;   // phones
let allEv: number, for1A: number, for2B: number, staffEv: number;

async function addEvent(title: string, audience?: unknown, audienceType?: string) {
  const r = await post("/api/super-admin/events", { title, description: "d", eventDate: "2099-11-11", eventType: "Other", venue: "Hall", audience, audienceType });
  expect(r.status, r.text).toBe(200);
  events.push(r.json.id);
  return r.json.id as number;
}
const idsFor = async (headers: Record<string, string>) => ((await get("/api/super-admin/events", headers)).json.events as any[]).map(e => e.id);

beforeAll(async () => {
  const a = await makeStudent({ class: "1", section: "A" });
  const b = await makeStudent({ class: "2", section: "B" });
  parent1A = a.fatherPhone; parent2B = b.fatherPhone;
  allEv = await addEvent(uniq("EvAll"));
  for1A = await addEvent(uniq("Ev1A"), [{ classId: "1", section: "A" }, { classId: "1", section: "A" }]);
  for2B = await addEvent(uniq("Ev2B"), [{ classId: "2", section: "B" }]);
  staffEv = await addEvent(uniq("EvStaff"), [{ classId: "1", section: "A" }], "staff");   // classes sent with staff are dropped
});
afterAll(async () => { for (const id of events) await del(`/api/super-admin/events/${id}`); cleanupTestData(); });

describe("API-EVA event audience", () => {
  it("API-EVA-1 the picked classes are saved (duplicates once); \"All\" saves none; staff see every event with its audience", async () => {
    expect(count("event_audience", "event_id = ?", allEv)).toBe(0);
    expect(count("event_audience", "event_id = ?", for1A)).toBe(1);
    const list = (await get("/api/super-admin/events")).json.events as any[];
    expect(list.find(e => e.id === allEv).audience).toEqual([]);
    expect(list.find(e => e.id === for1A).audience).toEqual([{ classId: "1", section: "A" }]);
    expect(list.find(e => e.id === allEv).audienceType).toBe("all");
    expect(list.find(e => e.id === for1A).audienceType).toBe("classes");
    const t = await makeTeacher();
    for (const h of [withCookie(await mint(teacherSession(t))), withCookie(await mint(accountantSession(1)))]) {
      const ids = await idsFor(h);
      for (const id of [allEv, for1A, for2B, staffEv]) expect(ids).toContain(id);
    }
  });

  it("API-EVA-2 a parent sees \"All\" events and their own child's class, not other classes (web)", async () => {
    const ids1A = await idsFor(withCookie(await mint(parentSession(parent1A))));
    expect(ids1A).toContain(allEv); expect(ids1A).toContain(for1A); expect(ids1A).not.toContain(for2B);
    const ids2B = await idsFor(withCookie(await mint(parentSession(parent2B))));
    expect(ids2B).toContain(allEv); expect(ids2B).toContain(for2B); expect(ids2B).not.toContain(for1A);
  });

  it("API-EVA-3 the parent app gets the same filtered list", async () => {
    const sid = one("SELECT id FROM students WHERE father_phone = ?", parent1A).id;
    const gen = await post(`/api/super-admin/students/${sid}/password`);
    const login = await post("/api/mobile/login", { username: parent1A, password: gen.json.password });
    expect(login.status, login.text).toBe(200);
    const ids = ((await get("/api/mobile/events", bearer(login.json.token))).json.events as any[]).map(e => e.id);
    expect(ids).toContain(allEv); expect(ids).toContain(for1A); expect(ids).not.toContain(for2B);
    expect(ids).not.toContain(staffEv);
    const ov = await get(`/api/mobile/children/${sid}/overview`, bearer(login.json.token));
    expect(JSON.stringify(ov.json)).not.toContain(`"id":${staffEv},`);
  });

  it("API-EVA-4 editing changes the audience; an edit without `audience` keeps it", async () => {
    const base = { title: "x", description: "d", eventDate: "2099-11-11", eventType: "Other", venue: "Hall" };
    expect((await put(`/api/super-admin/events/${for2B}`, { ...base, audience: [{ classId: "1", section: "A" }] })).status).toBe(200);
    expect(one("SELECT class_id, section FROM event_audience WHERE event_id = ?", for2B)).toEqual({ class_id: "1", section: "A" });
    expect((await put(`/api/super-admin/events/${for2B}`, base)).status).toBe(200);
    expect(count("event_audience", "event_id = ?", for2B)).toBe(1);
    expect((await put(`/api/super-admin/events/${for2B}`, { ...base, audience: "all" })).status).toBe(200);
    expect(count("event_audience", "event_id = ?", for2B)).toBe(0);
  });

  it("API-EVA-5 a class-only event notifies only that class's parents", async () => {
    const before2B = count("notifications", "phone = ?", parent2B);
    const id = await addEvent(uniq("EvNotify"), [{ classId: "1", section: "A" }]);
    expect(count("notifications", "phone = ? AND dedupe_key = ?", parent1A, `event-${id}`)).toBe(1);
    expect(count("notifications", "phone = ?", parent2B)).toBe(before2B);
  });

  it("API-EVA-6 Teachers/Staff only: saved with no classes; staff see it, no parent does (web)", async () => {
    expect(one("SELECT audience_type FROM school_events WHERE id = ?", staffEv)).toEqual({ audience_type: "staff" });
    expect(count("event_audience", "event_id = ?", staffEv)).toBe(0);
    const ev = ((await get("/api/super-admin/events")).json.events as any[]).find(e => e.id === staffEv);
    expect(ev).toMatchObject({ audienceType: "staff", audience: [] });
    for (const p of [parent1A, parent2B]) expect(await idsFor(withCookie(await mint(parentSession(p))))).not.toContain(staffEv);
  });

  it("API-EVA-7 a Teachers/Staff only event tells no parent, but staff get the event notification", async () => {
    const before = count("notifications", "phone IN (?, ?)", parent1A, parent2B);
    const id = await addEvent(uniq("EvStaffNotify"), [], "staff");
    expect(count("notifications", "dedupe_key = ?", `event-${id}`)).toBe(0);
    expect(count("notifications", "phone IN (?, ?)", parent1A, parent2B)).toBe(before);
    expect(count("staff_notifications", "type = 'event' AND audience = 'teachers' AND body LIKE ?", "%EvStaffNotify%")).toBeGreaterThan(0);
  });

  it("API-EVA-8 an edit without a type keeps Teachers/Staff only; changing it to All shows it to parents again", async () => {
    const base = { title: "x", description: "d", eventDate: "2099-11-11", eventType: "Other", venue: "Hall" };
    const id = await addEvent(uniq("EvStaffEdit"), [], "staff");
    expect((await put(`/api/super-admin/events/${id}`, { ...base, audience: [] })).status).toBe(200);   // an older app sends no type
    expect(one("SELECT audience_type FROM school_events WHERE id = ?", id)).toEqual({ audience_type: "staff" });
    expect((await put(`/api/super-admin/events/${id}`, { ...base, audience: [], audienceType: "all" })).status).toBe(200);
    expect(await idsFor(withCookie(await mint(parentSession(parent2B))))).toContain(id);
    expect((await put(`/api/super-admin/events/${id}`, { ...base, audience: [{ classId: "1", section: "A" }] })).status).toBe(200);
    expect(one("SELECT audience_type FROM school_events WHERE id = ?", id)).toEqual({ audience_type: "classes" });
  });

  it("API-EVA-9 \"classes\" with no class picked, or an unknown type, is refused", async () => {
    const body = { title: uniq("EvBad"), description: "d", eventDate: "2099-11-11", eventType: "Other", venue: "Hall" };
    expect((await post("/api/super-admin/events", { ...body, audience: [], audienceType: "classes" })).status).toBe(400);
    expect((await post("/api/super-admin/events", { ...body, audienceType: "parents" })).status).toBe(400);
  });
});
