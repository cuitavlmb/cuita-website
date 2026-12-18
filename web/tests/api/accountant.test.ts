// What an accountant (and a teacher) may do: everything an office needs, but never see or change anyone's pay.
import { describe, it, expect, afterAll } from "vitest";
import { get, post, api, withCookie } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { mint, teacherSession, accountantSession } from "../helpers/session";

afterAll(() => cleanupTestData());

const asAccountant = async () => withCookie(await mint(accountantSession(1)));

describe("API-ACC accountant and teacher permissions", () => {
  it("API-ACC-1 an accountant resets a parent password", async () => {
    const s = await makeStudent({ class: "2", section: "A" });
    const r = await api("POST", `/api/super-admin/students/${s.id}/password`, {}, await asAccountant());
    expect(r.status).toBe(200);
    expect((r.json as any).password).toBeTruthy();
  });

  it("API-ACC-2 a teacher resets a parent password only for a class they teach", async () => {
    const t = await makeTeacher({ classes: ["2"] });
    const h = withCookie(await mint(teacherSession(t)));
    const own = await makeStudent({ class: "2", section: "A" });
    const other = await makeStudent({ class: "5", section: "A" });
    expect((await api("POST", `/api/super-admin/students/${own.id}/password`, {}, h)).status).toBe(200);
    expect((await api("POST", `/api/super-admin/students/${other.id}/password`, {}, h)).status).toBe(403);
  });

  it("API-ACC-3 an accountant sees teachers and staff but no salary; the super admin still does", async () => {
    const name = uniq("Sal");
    const created = await post("/api/super-admin/teachers", { name, subjects: ["English"], salary: 54321 });
    expect(created.status).toBe(200);
    const acct = await asAccountant();
    for (const url of ["/api/super-admin/teachers", "/api/super-admin/staff", "/api/super-admin/dashboard-stats"]) {
      const j: any = (await get(url, acct)).json;
      const rows: any[] = url.endsWith("teachers") ? j.teachers : url.endsWith("staff") ? j.staffs : [...j.teachers, ...j.staffs];
      expect(rows.length, url).toBeGreaterThan(0);
      expect(rows.every(r => !("salary" in r)), `${url} leaks salary`).toBe(true);
    }
    const mine: any = ((await get("/api/super-admin/teachers")).json as any).teachers.find((t: any) => t.name === name);
    expect(mine.salary).toBe(54321);
  });

  it("API-ACC-4 an accountant can edit a teacher without touching the salary", async () => {
    const name = uniq("Sal");
    const created: any = (await post("/api/super-admin/teachers", { name, subjects: ["English"], salary: 11111 })).json;
    const id = created.id;
    const r = await api("PUT", `/api/super-admin/teachers/${id}`, { name, subjects: ["English"], salary: 999999, joiningDate: "2026-01-01" }, await asAccountant());
    expect(r.status).toBe(200);
    const mine: any = ((await get("/api/super-admin/teachers")).json as any).teachers.find((t: any) => t.name === name);
    expect(mine.salary).toBe(11111);
  });

  it("API-ACC-5 an accountant cannot create accountants or mint their passwords", async () => {
    const acct = await asAccountant();
    expect((await api("POST", "/api/super-admin/staff", { name: uniq("Acc"), role: "Accountant" }, acct)).status).toBe(403);
    expect((await api("POST", "/api/super-admin/staff/1/password", {}, acct)).status).toBe(403);
  });
});
