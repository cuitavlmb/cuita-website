// Each portal keeps its own login cookie, so a super admin and a teacher can be logged in at the same time in one browser.
import { describe, it, expect, afterAll } from "vitest";
import { api, anon } from "../helpers/api";
import { makeTeacher, cleanupTestData } from "../helpers/fixtures";
import { mint, teacherSession, superAdminSession } from "../helpers/session";

afterAll(() => cleanupTestData());

describe("API-PCK one login cookie per portal", () => {
  it("API-PCK-1 with both cookies in the browser, each page is judged by its own portal's login", async () => {
    const t = await makeTeacher({ classes: ["2"] });
    const cookie = `sid_teacher=${await mint(teacherSession(t))}; sid_superadmin=${await mint(superAdminSession)}`;
    const as = (referer: string) => ({ cookie, referer: `http://127.0.0.1:3100${referer}` });

    const teacherView = await api("GET", "/api/teacher/students", undefined, as("/teacher"));
    expect(teacherView.status).toBe(200);
    expect((teacherView.json as any).assignedClasses).toContain("2");

    const adminView = await api("GET", "/api/auth/me", undefined, as("/super-admin"));
    expect((adminView.json as any).role).toBe("superadmin");
    const teacherMe = await api("GET", "/api/auth/me", undefined, as("/teacher"));
    expect((teacherMe.json as any).role).toBe("teacher");
  });

  it("API-PCK-2 a portal whose own cookie is missing is logged out, not served by another portal's login", async () => {
    const cookie = `sid_superadmin=${await mint(superAdminSession)}`;
    const r = await api("GET", "/api/teacher/students", undefined, { cookie, referer: "http://127.0.0.1:3100/teacher" });
    expect([401, 403]).toContain(r.status);
  });

  it("API-PCK-3 logging out one portal leaves the other logged in", async () => {
    const out = await api("POST", "/api/auth/logout", {}, { ...anon, referer: "http://127.0.0.1:3100/teacher" });
    const set = out.headers.get("set-cookie") || "";
    expect(set).toMatch(/sid_teacher=;/);
    expect(set).not.toMatch(/sid_superadmin=;/);
  });
});
