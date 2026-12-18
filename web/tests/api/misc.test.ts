import { describe, it, expect, afterAll } from "vitest";
import { get, post, put, patch, del, upload } from "../helpers/api";
import { makeStudent, makeTeacher, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, count } from "../helpers/db";

afterAll(() => {
  cleanupTestData();
});

describe("API-ENQ enquiries (public form + admin)", () => {
  it("API-ENQ-1 public enquiry is stored with status New and shows in the admin list", async () => {
    const student = uniq("EnqStu");
    const r = await post("/api/public/enquiries", { studentName: student, parentName: "ZZ_TEST Parent", phone: "9876543210", classApplyingFor: "LKG" });
    expect(r.status).toBeLessThan(300);
    const row = one("SELECT * FROM admission_enquiries WHERE student_name = ?", student);
    expect(row).toBeTruthy();
    expect(row.status).toBe("New");
    const list = await get("/api/super-admin/enquiries");
    expect(JSON.stringify(list.json)).toContain(student);
  });

  it("API-ENQ-2 required fields: studentName, parentName, phone", async () => {
    for (const missing of ["studentName", "parentName", "phone"]) {
      const body: any = { studentName: "a", parentName: "b", phone: "9876543210" };
      delete body[missing];
      expect((await post("/api/public/enquiries", body)).status, missing).toBe(400);
    }
  });

  it("API-ENQ-3 a phone number that is not 10 digits is refused", async () => {
    const r = await post("/api/public/enquiries", { studentName: uniq("E"), parentName: "p", phone: "abc" });
    expect(r.status).toBe(400);
  });

  it("API-ENQ-4 very long text is refused or trimmed", async () => {
    const r = await post("/api/public/enquiries", { studentName: "x".repeat(100000), parentName: "p", phone: "9876543210" });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it("API-ENQ-5 admin can change status and delete; an invalid status is refused", async () => {
    const student = uniq("EnqAdm");
    await post("/api/public/enquiries", { studentName: student, parentName: "p", phone: "9876543210" });
    const id = one("SELECT id FROM admission_enquiries WHERE student_name = ?", student).id;
    expect((await put(`/api/super-admin/enquiries/${id}`, { status: "Contacted" })).status).toBe(200);
    expect(one("SELECT status FROM admission_enquiries WHERE id = ?", id).status).toBe("Contacted");
    expect((await put(`/api/super-admin/enquiries/${id}`, { status: "Banana" })).status).toBe(400);
    expect((await del(`/api/super-admin/enquiries/${id}`)).status).toBe(200);
    expect(count("admission_enquiries", "id = ?", id)).toBe(0);
  });

  it("API-ENQ-6 HTML in an enquiry is stored as text (never executed) - verified later in the UI tests", async () => {
    const student = `${uniq("Xss")}<img src=x onerror=alert(1)>`;
    const r = await post("/api/public/enquiries", { studentName: student, parentName: "<script>alert(1)</script>", phone: "9876543210" });
    expect(r.status).toBeLessThan(300);
    expect(one("SELECT student_name FROM admission_enquiries WHERE student_name = ?", student)).toBeTruthy();
  });
});

describe("API-EVT events", () => {
  it("API-EVT-1 create, list, update, delete", async () => {
    const title = uniq("Event");
    const c = await post("/api/super-admin/events", { title, description: "d", eventDate: "2031-10-10", eventType: "Other", venue: "Hall" });
    expect(c.status).toBe(200);
    const id = c.json.id;
    expect(JSON.stringify((await get("/api/super-admin/events")).json)).toContain(title);
    expect((await put(`/api/super-admin/events/${id}`, { title: title + " v2", description: "d2", eventDate: "2031-10-11", eventType: "Other", venue: "Hall 2", isCompleted: true })).status).toBe(200);
    expect(one("SELECT title, venue, event_date, is_completed FROM school_events WHERE id = ?", id)).toMatchObject({ title: title + " v2", venue: "Hall 2", event_date: "2031-10-11", is_completed: 1 });
    expect((await del(`/api/super-admin/events/${id}`)).status).toBe(200);
    expect(count("school_events", "id = ?", id)).toBe(0);
  });
  it("API-EVT-2 an event without a date is refused", async () => {
    const r = await post("/api/super-admin/events", { title: uniq("NoDate") });
    expect(r.status).toBe(400);
  });
  it("API-EVT-3 an invalid date string is refused", async () => {
    const r = await post("/api/super-admin/events", { title: uniq("BadDate"), eventDate: "31/31/2031" });
    expect(r.status).toBe(400);
  });
});

describe("API-LEV leave applications (web admin)", () => {
  const body = (over: Record<string, unknown> = {}) => ({ applicantId: 1, applicantType: "Student", applicantName: "ZZ_TEST", classSection: "1-A", leaveType: "Casual Leave", fromDate: "2031-11-01", toDate: "2031-11-02", totalDays: 2, reason: "fever", ...over });
  it("API-LEV-1 create (Pending), approve with remarks, then delete", async () => {
    const s = await makeStudent();
    const c = await post("/api/super-admin/leaves", body({ applicantId: s.id }));
    expect(c.status).toBe(200);
    const id = c.json.id;
    expect(one("SELECT status, total_days FROM leave_applications WHERE id = ?", id)).toEqual({ status: "Pending", total_days: 2 });
    expect((await put(`/api/super-admin/leaves/${id}`, { status: "Approved", reviewedBy: "Admin", remarks: "ok" })).status).toBe(200);
    expect(one("SELECT status, reviewed_by, remarks FROM leave_applications WHERE id = ?", id)).toEqual({ status: "Approved", reviewed_by: "Admin", remarks: "ok" });
    expect((await del(`/api/super-admin/leaves/${id}`)).status).toBe(200);
  });
  it("API-LEV-2 an invalid status is refused", async () => {
    const c = await post("/api/super-admin/leaves", body());
    const r = await put(`/api/super-admin/leaves/${c.json.id}`, { status: "Banana" });
    expect(r.status).toBe(400);
  });
  it("API-LEV-3 to-date before from-date is refused", async () => {
    const r = await post("/api/super-admin/leaves", body({ fromDate: "2031-11-10", toDate: "2031-11-01" }));
    expect(r.status).toBe(400);
  });
  it("API-LEV-5 half day leave: Session 1 / Session 2 for one day count 0.5 day; full day counts the calendar days", async () => {
    const s = await makeStudent();
    const h1 = await post("/api/super-admin/leaves", body({ applicantId: s.id, fromDate: "2031-11-05", toDate: "2031-11-05", session: "Session 1" }));
    expect(h1.status, h1.text).toBe(200);
    expect(one("SELECT leave_session, total_days FROM leave_applications WHERE id = ?", h1.json.id)).toEqual({ leave_session: "Session 1", total_days: 0.5 });
    const h2 = await post("/api/super-admin/leaves", body({ applicantId: s.id, fromDate: "2031-11-06", toDate: "2031-11-06", leaveSession: "Session 2" }));
    expect(one("SELECT leave_session FROM leave_applications WHERE id = ?", h2.json.id)).toEqual({ leave_session: "Session 2" });
    const full = await post("/api/super-admin/leaves", body({ applicantId: s.id, fromDate: "2031-11-07", toDate: "2031-11-09", totalDays: 99 }));
    expect(one("SELECT leave_session, total_days FROM leave_applications WHERE id = ?", full.json.id)).toEqual({ leave_session: "Full Day", total_days: 3 });
    const listed = (await get("/api/super-admin/leaves")).json.leaves.find((l: any) => l.id === h1.json.id);
    expect(listed.leave_session).toBe("Session 1");
  });
  it("API-LEV-6 a half day must be one day, and the session must be known", async () => {
    expect((await post("/api/super-admin/leaves", body({ session: "Session 1" }))).status).toBe(400);      // 2031-11-01 to 02
    expect((await post("/api/super-admin/leaves", body({ fromDate: "2031-11-03", toDate: "2031-11-03", session: "Evening" }))).status).toBe(400);
  });
  it("API-LEV-4 a leave with no applicant or dates is refused with a clear error", async () => {
    const r = await post("/api/super-admin/leaves", { reason: "x" });
    expect(r.status).toBe(400);
  });
});

describe("API-EXP expenditures", () => {
  it("API-EXP-1 create, list, edit with history; there is no delete route", async () => {
    const description = uniq("Spend");
    const c = await post("/api/super-admin/expenditures", { description, category: "Other", amount: 450, paidTo: "Vendor", paymentMode: "Cash", addedBy: "T" });
    expect(c.status, c.text).toBe(200);
    const id = c.json.id;
    expect(one("SELECT amount, paid_to FROM expenditure_records WHERE id = ?", id)).toEqual({ amount: 450, paid_to: "Vendor" });
    const u = await put(`/api/super-admin/expenditures/${id}`, { date: "2031-12-01", description, category: "Other", amount: 500, time: "10:00:00", paidTo: "Vendor", paymentMode: "UPI", changes: "Amount 450 -> 500", editedBy: "T" });
    expect(u.status, u.text).toBe(200);
    expect(one("SELECT amount, payment_mode FROM expenditure_records WHERE id = ?", id)).toEqual({ amount: 500, payment_mode: "UPI" });
    expect(count("edit_history", "entity_type='expenditure' AND entity_id = ?", id)).toBe(1);
    expect((await del(`/api/super-admin/expenditures/${id}`)).status).toBeGreaterThanOrEqual(400);
  });
  it("API-EXP-3 editing an expenditure without a time still works (the time is optional in the API)", async () => {
    const c = await post("/api/super-admin/expenditures", { description: uniq("NoTime"), amount: 10 });
    const u = await put(`/api/super-admin/expenditures/${c.json.id}`, { date: "2031-12-02", description: "x", amount: 11 });
    expect(u.status, u.text).toBe(200);   // today: NOT NULL constraint failed: expenditure_records.time -> 500
  });
  it("API-EXP-2 zero, negative or non-numeric amounts are refused", async () => {
    for (const amount of [0, -100, "abc"]) {
      const r = await post("/api/super-admin/expenditures", { description: uniq("Bad"), amount });
      expect(r.status, String(amount)).toBe(400);
    }
  });
});

describe("API-LKP lookup lists (event types, leave types, categories, payment modes, UPI, schools)", () => {
  const lists: [string, string, string][] = [
    ["event-types", "name", "eventTypes"], ["leave-types", "name", "leaveTypes"],
    ["expenditure-categories", "name", "categories"], ["payment-modes", "name", "paymentModes"],
  ];
  for (const [route, field] of lists) {
    it(`API-LKP-${route} add, list, refuse blank, delete`, async () => {
      const name = uniq("L");
      expect((await post(`/api/super-admin/${route}`, { [field]: name })).status).toBe(200);
      expect(JSON.stringify((await get(`/api/super-admin/${route}`)).json)).toContain(name);
      expect((await post(`/api/super-admin/${route}`, { [field]: "" })).status).toBe(400);
      expect((await del(`/api/super-admin/${route}`, { [field]: name })).status).toBe(200);
      expect(JSON.stringify((await get(`/api/super-admin/${route}`)).json)).not.toContain(name);
    });
  }
  it("API-LKP-upi UPI accounts: add, list, refuse blank, delete by id", async () => {
    const label = uniq("UPI");
    expect((await post("/api/super-admin/upi-accounts", { label })).status).toBe(200);
    const list = await get("/api/super-admin/upi-accounts");
    const found = (list.json.upiAccounts ?? list.json.accounts ?? list.json).find?.((a: any) => a.label === label);
    expect(found).toBeTruthy();
    expect((await post("/api/super-admin/upi-accounts", { label: "" })).status).toBe(400);
    expect((await del("/api/super-admin/upi-accounts", { id: found.id })).status).toBe(200);
  });
  it("API-LKP-school schools: list works and a blank name is refused", async () => {
    expect((await get("/api/super-admin/schools")).status).toBe(200);
    expect(JSON.stringify((await get("/api/super-admin/schools")).json)).toContain("CUITA School");
    expect((await post("/api/super-admin/schools", { name: "" })).status).toBe(400);
  });
  it("API-LKP-school2 a new school can be added and removed", async () => {
    // POST inserts without the NOT NULL column schools.code, so adding a school always fails with a 500.
    const name = uniq("School");
    const sc = await post("/api/super-admin/schools", { name });
    await del("/api/super-admin/schools", { name });
    expect(sc.status, sc.text).toBe(200);
  });
  it("API-LKP-set system settings: academic year is readable and writable; key + value required", async () => {
    const before = await get("/api/super-admin/system-settings");
    expect(before.json.settings.academic_year).toBeTruthy();
    expect((await post("/api/super-admin/system-settings", { key: "zz_test_key", value: "1" })).status).toBe(200);
    expect((await get("/api/super-admin/system-settings")).json.settings.zz_test_key).toBe("1");
    expect((await post("/api/super-admin/system-settings", { key: "zz_test_key" })).status).toBe(400);
    expect((await post("/api/super-admin/system-settings", { value: "x" })).status).toBe(400);
    (await import("../helpers/db")).db().prepare("DELETE FROM system_settings WHERE key = 'zz_test_key'").run();
  });
});

describe("API-HWK homework and messages (teacher side)", () => {
  it("API-HWK-1 homework: save, list, upsert on the same day/class/subject, delete; assigned classes only", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const body = { teacherId: t.id, date: "2031-12-12", classId: "1", section: "A", subject: "English", content: "Page 1" };
    expect((await post("/api/teacher/homework", body)).status).toBeLessThan(300);
    expect((await post("/api/teacher/homework", { ...body, content: "Page 2" })).status).toBeLessThan(300);
    expect(count("homework", "date = '2031-12-12' AND class_id = '1' AND section = 'A' AND subject = 'English'")).toBe(1);
    expect(one("SELECT content FROM homework WHERE date = '2031-12-12' AND class_id = '1' AND subject = 'English'").content).toBe("Page 2");
    expect((await post("/api/teacher/homework", { ...body, classId: "5" })).status).toBe(403);
    expect((await post("/api/teacher/homework", { ...body, content: "" })).status).toBe(400);
    expect((await post("/api/teacher/homework", { ...body, content: "x".repeat(10001) })).status).toBe(400);
  });
  it("API-HWK-2 only the class teacher can answer a parent message (unknown message / not a teacher -> refused)", async () => {
    const r = await patch("/api/teacher/messages/99999999", { reply: "hi", repliedBy: "anyone" });
        expect(r.status).toBeGreaterThanOrEqual(400);
  });
});

describe("API-PHO people photos", () => {
  const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));
  it("API-PHO-1 upload, fetch, replace and delete a photo (id with letters/digits/_/- only)", async () => {
    const id = uniq("PH");
    const up = await upload(`/api/people/photo/${id}`, "p.png", png, "image/png");
    expect(up.status).toBeLessThan(300);
    const g = await get(`/api/people/photo/${id}`);
    expect(g.status).toBe(200);
    expect((await del(`/api/people/photo/${id}`)).status).toBeLessThan(300);
    expect((await get(`/api/people/photo/${id}`)).status).toBe(404);
  });
  it("API-PHO-2 bad id and wrong file type are refused", async () => {
    expect((await upload(`/api/people/photo/${encodeURIComponent("../x")}`, "p.png", png, "image/png")).status).toBeGreaterThanOrEqual(400);
    const id = uniq("PH2");
    expect((await upload(`/api/people/photo/${id}`, "p.txt", new TextEncoder().encode("hello"), "text/plain")).status).toBeGreaterThanOrEqual(400);
  });
  it("API-PHO-3 a file that only claims to be an image (wrong content) is refused", async () => {
    const id = uniq("PH3");
    const r = await upload(`/api/people/photo/${id}`, "p.png", new TextEncoder().encode("<?php echo 1; ?>"), "image/png");
    await del(`/api/people/photo/${id}`);
    expect(r.status).toBeGreaterThanOrEqual(400);
  });
  it("API-PHO-4 a photo over 5 MB is refused", async () => {
    const id = uniq("PH4");
    const big = new Uint8Array(5 * 1024 * 1024 + 10);
    big.set(png);
    const r = await upload(`/api/people/photo/${id}`, "big.png", big, "image/png");
    await del(`/api/people/photo/${id}`);
    expect(r.status).toBeGreaterThanOrEqual(400);
  });
});

describe("API-CMS website content", () => {
  it("API-CMS-1 website content is readable without login and never cached", async () => {
    const r = await get("/api/content/website-content");
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toMatch(/no-store|no-cache/);
    expect(typeof r.json).toBe("object");
  });
  it("API-CMS-2 an unknown action is refused", async () => {
    const r = await put("/api/content/website-content", { action: "doesNotExist", payload: {} });
    expect(r.status).toBe(400);
  });
  it("API-CMS-3 uploaded-file route rejects path traversal", async () => {
    for (const bad of ["..%2F..%2Fpackage.json", "..%5C..%5Cpackage.json", "%2e%2e%2fpackage.json"]) {
      const r = await get(`/api/content/uploads/${bad}`);
      expect(r.status, bad).toBeGreaterThanOrEqual(400);
      expect(r.text).not.toContain('"dependencies"');
    }
  });
});

describe("API-ICON the browser-tab icon is the school badge", () => {
  const BASE = `http://127.0.0.1:${process.env.TEST_PORT || 3100}`;
  const png = async (path: string) => {
    const r = await fetch(BASE + path);
    const b = Buffer.from(await r.arrayBuffer());
    return { r, b, w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  };
  it("API-ICON-1 favicon.ico is a real multi-size icon (16, 32, 48 px), not the Next.js default", async () => {
    const r = await fetch(BASE + "/favicon.ico");
    expect(r.status).toBe(200);
    const b = Buffer.from(await r.arrayBuffer());
    expect(b.readUInt16LE(0)).toBe(0);
    expect(b.readUInt16LE(2), "an .ico file").toBe(1);
    expect(b.readUInt16LE(4), "3 sizes").toBe(3);
    expect([b[6], b[22], b[38]]).toEqual([16, 32, 48]);
    expect(b.length, "the Next.js default is 25931 bytes").not.toBe(25931);
  });
  it("API-ICON-2 icon.png is 512 x 512 and apple-icon.png is 180 x 180", async () => {
    const i = await png("/icon.png");
    expect(i.r.status).toBe(200);
    expect(i.r.headers.get("content-type") || "").toContain("image/png");
    expect([i.w, i.h]).toEqual([512, 512]);
    const a = await png("/apple-icon.png");
    expect(a.r.status).toBe(200);
    expect([a.w, a.h]).toEqual([180, 180]);
  });
  it("API-ICON-4 the web app manifest names the school and its icons load (shortcut / install uses the logo)", async () => {
    const r = await fetch(BASE + "/manifest.webmanifest");
    expect(r.status).toBe(200);
    const m: any = await r.json();
    expect(m.name).toContain("CUITA");
    expect(m.display).toBe("standalone");
    const sizes = (m.icons as any[]).map(i => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    for (const i of m.icons as any[]) {
      const f = await fetch(BASE + i.src);
      expect(f.status, i.src).toBe(200);
      expect(f.headers.get("content-type") || "", i.src).toContain("image/png");
    }
  });
  it("API-ICON-3 the home page links the icons", async () => {
    const html = await (await fetch(BASE + "/")).text();
    expect(html).toContain('rel="icon"');
    expect(html).toContain('rel="apple-touch-icon"');
  });
});

describe("API-TEAM the company logo shown in the footer credit", () => {
  const BASE = `http://127.0.0.1:${process.env.TEST_PORT || 3100}`;
  it("API-TEAM-1 the CUITA TECH SOLUTIONS logo is served as a JPEG picture", async () => {
    for (const file of ["cuita-logo.jpg"]) {
      const r = await fetch(`${BASE}/images/team/${file}`);
      expect(r.status, file).toBe(200);
      expect(r.headers.get("content-type") || "", file).toContain("image/jpeg");
      const b = Buffer.from(await r.arrayBuffer());
      expect([b[0], b[1], b[2]], `${file} is a real JPEG`).toEqual([0xff, 0xd8, 0xff]);
    }
  });
});
