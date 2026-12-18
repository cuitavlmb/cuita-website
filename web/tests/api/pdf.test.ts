// The PDFs the app downloads. The server draws them with the same code the website uses, so the phone and the browser
// show the same document. These tests check the files, the page counts and who may ask for what.
import { describe, it, expect, afterAll } from "vitest";
import { get, post, patch, api, anon } from "../helpers/api";
import { makeStudent, makeTeacher, makeTimetable, uniq, cleanupTestData } from "../helpers/fixtures";
import { mint, teacherSession, parentSession, accountantSession, contentSession, cookieHeader, superAdminToken } from "../helpers/session";
import { BASE } from "../helpers/env";

afterAll(() => cleanupTestData());

// covers: GET /api/pdf/receipt
// covers: GET /api/pdf/study-certificate
// covers: GET /api/pdf/drudikarana
// covers: GET /api/pdf/rural-study-certificate
// covers: GET /api/pdf/study-certificate-371j
// covers: GET /api/pdf/teacher-experience-letter
// covers: GET /api/super-admin/students/[id]/kannada
// covers: PATCH /api/super-admin/students/[id]/kannada
// covers: GET /api/pdf/report-card
// covers: GET /api/pdf/report-card-summary
// covers: GET /api/pdf/hall-ticket
// covers: GET /api/pdf/results
// covers: GET /api/pdf/fee-statement
// covers: GET /api/pdf/timetables

interface Pdf { status: number; type: string; bytes: Buffer; pages: number }
async function pdf(path: string, headers: Record<string, string> | null): Promise<Pdf> {
  const h = headers ?? { cookie: cookieHeader(await superAdminToken()) };
  const r = await fetch(BASE + path, { headers: h });
  const bytes = Buffer.from(await r.arrayBuffer());
  const pages = (bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  return { status: r.status, type: r.headers.get("content-type") || "", bytes, pages };
}
const isPdf = (p: Pdf) => p.status === 200 && p.type.includes("application/pdf") && p.bytes.subarray(0, 4).toString() === "%PDF";

describe("API-PDF PDFs made on the server", () => {
  it("API-PDF-1 the fee receipt PDF has the two copies on one page", async () => {
    const s = await makeStudent({ tuitionFee: 5000, sportsFee: 1000 });
    const no = uniq("RCP");
    const paid = await post("/api/super-admin/fee-collections", { studentId: s.id, studentName: s.name, class: "1", section: "A", school: "CUITA School", rollNo: "1", amount: 1500, paymentMode: "Cash", date: "2031-01-02", time: "10:00:00", receiptNo: no, collectedBy: "Tester", fbTuitionFee: 1000, fbSportsFee: 500 });
    expect(paid.status).toBe(200);
    const p = await pdf(`/api/pdf/receipt?receiptNo=${encodeURIComponent(no)}`, null);
    expect(isPdf(p)).toBe(true);
    expect(p.pages).toBe(1);
    expect((await pdf("/api/pdf/receipt?receiptNo=NOPE", null)).status).toBe(404);
  });

  it("API-PDF-2 the study certificate and the Drudikarana Patra are real one-page PDFs", async () => {
    const s = await makeStudent();
    for (const kind of ["study-certificate", "drudikarana"]) {
      const p = await pdf(`/api/pdf/${kind}?studentId=${s.id}`, null);
      expect(isPdf(p), kind).toBe(true);
      expect(p.pages, kind).toBe(1);
      expect(p.bytes.length, `${kind} holds the drawn page`).toBeGreaterThan(20_000);
    }
    expect((await pdf("/api/pdf/drudikarana?studentId=99999999", null)).status).toBe(404);
  });

  it("API-PDF-2b the two Kannada government certificates (Namune-2 and Annexure-C) are one-page PDFs, with or without typed details", async () => {
    const s = await makeStudent({ gender: "Female", dob: "2015-06-09" });
    const extra = encodeURIComponent(JSON.stringify({
      classFrom: "LKG", classTo: "3rd Standard", yearPassed: "2025-26", place: "Taluk", school: { headmaster: "Mrs Rao" },
      rows: [{ cls: "LKG to 3rd Standard", from: "2021-06-03", to: "2026-04-10", ref: "435/2006-07" }],
      exams: [{ cls: "3rd Standard", year: "2025-26", result: "ಉತ್ತೀರ್ಣ", ref: "435/2006-07" }],
    }));
    for (const kind of ["rural-study-certificate", "study-certificate-371j"]) {
      for (const q of ["", `&extra=${extra}`]) {
        const p = await pdf(`/api/pdf/${kind}?studentId=${s.id}${q}`, null);
        expect(isPdf(p), `${kind} ${q ? "with extra" : "defaults"}`).toBe(true);
        expect(p.pages, kind).toBe(1);
        expect(p.bytes.length, `${kind} holds the drawn page`).toBeGreaterThan(20_000);
      }
      expect((await pdf(`/api/pdf/${kind}?studentId=99999999`, null)).status, `${kind} unknown student`).toBe(404);
      expect((await pdf(`/api/pdf/${kind}?studentId=${s.id}&extra=%7Bnope`, null)).status, `${kind} bad extra`).toBe(400);
      expect((await pdf(`/api/pdf/${kind}?studentId=${s.id}&extra=${encodeURIComponent("x".repeat(7000))}`, null)).status, `${kind} huge extra`).toBe(400);
    }
  });

  it("API-PDF-2c the Kannada name and address of a student: suggested from the English record, saved, trimmed, and only for the office", async () => {
    const s = await makeStudent({ name: uniq("Ravi Shetty"), fatherName: "Venkatesh Reddy", gender: "Male" });
    const url = `/api/super-admin/students/${s.id}/kannada`;
    const first = await get(url);
    expect(first.status).toBe(200);
    expect(Object.values(first.json.saved).every(v => v === "")).toBe(true);                  // nothing saved yet
    expect(first.json.suggested.father).toBe("ವೆಂಕಟೇಶ ರೆಡ್ಡಿ");                              // the automatic suggestion
    // saving keeps only what was sent, trimmed and capped; other fields stay as they were
    expect((await patch(url, { name: "  ರವಿ   ಶೆಟ್ಟಿ ", district: "ಜಿಲ್ಲೆ", village: "ಅ".repeat(300) })).status).toBe(200);
    const saved = (await get(url)).json.saved;
    expect(saved.name).toBe("ರವಿ ಶೆಟ್ಟಿ");
    expect(saved.district).toBe("ಜಿಲ್ಲೆ");
    expect(saved.village.length).toBe(120);
    expect(saved.father).toBe("");
    expect((await patch(url, {})).status).toBe(400);
    expect((await patch("/api/super-admin/students/99999999/kannada", { name: "x" })).status).toBe(404);
    expect((await get("/api/super-admin/students/99999999/kannada")).status).toBe(404);
    // both certificates still make one page with the saved text
    for (const kind of ["rural-study-certificate", "study-certificate-371j"]) {
      const p = await pdf(`/api/pdf/${kind}?studentId=${s.id}`, null);
      expect(isPdf(p), kind).toBe(true);
      expect(p.pages, kind).toBe(1);
    }
    // the office may use it; a teacher, a parent and a visitor may not
    const t = await makeTeacher({ classes: ["1"] });
    const acc = { cookie: cookieHeader(await mint(accountantSession(1))) };
    expect((await get(url, acc)).status).toBe(200);
    expect((await patch(url, { father: "ವೆಂಕಟೇಶ" }, acc)).status).toBe(200);
    for (const who of [{ cookie: cookieHeader(await mint(teacherSession(t))) }, { cookie: cookieHeader(await mint(parentSession(s.fatherPhone))) }]) {
      expect((await get(url, who)).status).toBe(403);
      expect((await patch(url, { name: "x" }, who)).status).toBe(403);
    }
    expect((await api("PATCH", url, { name: "x" }, anon)).status).toBe(401);
    expect((await get(url, anon)).status).toBe(401);
  });

  it("API-PDF-2d the teacher service letter: super admin only, one page, several subjects and classes, bad requests refused", async () => {
    const t = await makeTeacher({ subjects: ["Mathematics", "Science", "English"], classes: ["1", "2", "3"], joiningDate: "2021-06-03" });
    const url = `/api/pdf/teacher-experience-letter?teacherId=${t.id}`;
    for (const q of ["", `&extra=${encodeURIComponent(JSON.stringify({ endDate: "2026-04-10", designation: "Senior Teacher", pronoun: "she", signatoryName: "Mrs Kavitha", signatoryTitle: "Headmaster/Secretary" }))}`]) {
      const p = await pdf(url + q, null);
      expect(isPdf(p), q || "defaults").toBe(true);
      expect(p.pages).toBe(1);
      expect(p.bytes.length).toBeGreaterThan(15_000);
    }
    expect((await pdf("/api/pdf/teacher-experience-letter?teacherId=99999999", null)).status).toBe(404);
    expect((await pdf("/api/pdf/teacher-experience-letter", null)).status).toBe(404);
    expect((await pdf(`${url}&extra=%7Bnope`, null)).status).toBe(400);
    expect((await pdf(`${url}&extra=${encodeURIComponent("x".repeat(4000))}`, null)).status).toBe(400);
    // only the super admin: not an accountant, a teacher, a parent, the content manager or a visitor
    const other = await makeTeacher({ classes: ["1"] });
    const s = await makeStudent();
    const who = {
      accountant: { cookie: cookieHeader(await mint(accountantSession(1))) },
      teacher: { cookie: cookieHeader(await mint(teacherSession(other))) },
      parent: { cookie: cookieHeader(await mint(parentSession(s.fatherPhone))) },
      content: { cookie: cookieHeader(await mint(contentSession)) },
    };
    for (const [name, h] of Object.entries(who)) expect((await pdf(url, h)).status, name).toBe(403);
    expect((await pdf(url, anon)).status).toBe(401);
  });

  it("API-PDF-3 a report card for one student and for a whole class (one page each)", async () => {
    const a = await makeStudent({ class: "3", section: "B" });
    await makeStudent({ class: "3", section: "B" });
    for (const kind of ["sem1", "sem2", "annual"]) {
      const one = await pdf(`/api/pdf/report-card?kind=${kind}&studentId=${a.id}`, null);
      expect(isPdf(one), kind).toBe(true);
      expect(one.pages, kind).toBe(1);
    }
    const cls = await pdf("/api/pdf/report-card?kind=sem1&class=3&section=B", null);
    expect(isPdf(cls)).toBe(true);
    expect(cls.pages).toBeGreaterThanOrEqual(2);
    expect((await pdf(`/api/pdf/report-card?kind=bad&studentId=${a.id}`, null)).status).toBe(400);
    expect((await pdf("/api/pdf/report-card?kind=sem1", null)).status).toBe(400);
    expect((await pdf("/api/pdf/report-card?kind=sem1&studentId=99999999", null)).status).toBe(404);
  });

  it("API-PDF-4 admit cards: one student, and the class in one PDF", async () => {
    const a = await makeStudent({ class: "4", section: "A" });
    await makeStudent({ class: "4", section: "A" });
    const tt = await makeTimetable({ classNum: "4", entries: [{ subject: "English", date: "2031-06-01", startTime: "10:00", endTime: "12:00", maxMarks: 15 }, { subject: "Maths", date: "2031-06-02", startTime: "10:00", endTime: "12:00", maxMarks: 15 }] });
    const one = await pdf(`/api/pdf/hall-ticket?timetableId=${tt}&studentId=${a.id}`, null);
    expect(isPdf(one)).toBe(true);
    expect(one.pages).toBe(1);
    const cls = await pdf(`/api/pdf/hall-ticket?timetableId=${tt}&class=4&section=A`, null);
    expect(isPdf(cls)).toBe(true);
    expect(cls.pages).toBeGreaterThanOrEqual(2);
    expect((await pdf("/api/pdf/hall-ticket?timetableId=99999999&studentId=1", null)).status).toBe(404);
  });

  it("API-PDF-5 who may download what", async () => {
    const own = await makeStudent({ class: "2", section: "A" });
    const other = await makeStudent({ class: "5", section: "A" });
    const t = await makeTeacher({ classes: ["2"] });
    const teacher = { cookie: cookieHeader(await mint(teacherSession(t))) };
    const accountant = { cookie: cookieHeader(await mint(accountantSession(1))) };
    const parent = { cookie: cookieHeader(await mint(parentSession(own.fatherPhone))) };
    const content = { cookie: cookieHeader(await mint(contentSession)) };

    // a teacher: report cards and admit cards of their own classes only
    expect(isPdf(await pdf(`/api/pdf/report-card?kind=sem1&studentId=${own.id}`, teacher))).toBe(true);
    expect((await pdf(`/api/pdf/report-card?kind=sem1&studentId=${other.id}`, teacher)).status).toBe(403);
    expect((await pdf("/api/pdf/report-card?kind=sem1&class=5&section=A", teacher)).status).toBe(403);
    // receipts and certificates are for the office
    expect((await pdf(`/api/pdf/study-certificate?studentId=${own.id}`, teacher)).status).toBe(403);
    expect((await pdf("/api/pdf/receipt?receiptNo=x", teacher)).status).toBe(403);
    // the accountant may get everything
    expect(isPdf(await pdf(`/api/pdf/study-certificate?studentId=${other.id}`, accountant))).toBe(true);
    for (const kind of ["rural-study-certificate", "study-certificate-371j"]) {
      expect(isPdf(await pdf(`/api/pdf/${kind}?studentId=${other.id}`, accountant)), `${kind} accountant`).toBe(true);
      expect((await pdf(`/api/pdf/${kind}?studentId=${own.id}`, teacher)).status, `${kind} teacher`).toBe(403);
      expect((await pdf(`/api/pdf/${kind}?studentId=${own.id}`, parent)).status, `${kind} parent`).toBe(403);
      expect((await pdf(`/api/pdf/${kind}?studentId=${own.id}`, content)).status, `${kind} content`).toBe(403);
      expect((await pdf(`/api/pdf/${kind}?studentId=${own.id}`, anon)).status, `${kind} anonymous`).toBe(401);
    }
    // parents and the content manager may not; nobody without a login
    for (const who of [parent, content]) {
      expect((await pdf(`/api/pdf/report-card?kind=sem1&studentId=${own.id}`, who)).status).toBe(403);
      expect((await pdf(`/api/pdf/drudikarana?studentId=${own.id}`, who)).status).toBe(403);
    }
    expect((await pdf(`/api/pdf/report-card?kind=sem1&studentId=${own.id}`, anon)).status).toBe(401);
  });

  it("API-PDF-6 fee statements, timetables, results and the report-card summary", async () => {
    const s = await makeStudent({ class: "1", section: "A", tuitionFee: 5000, sportsFee: 1000 });
    const no = uniq("RCP");
    const paid = await post("/api/super-admin/fee-collections", { studentId: s.id, studentName: s.name, class: "1", section: "A", school: "CUITA School", rollNo: "1", amount: 1000, paymentMode: "Cash", date: "2031-01-02", time: "10:00:00", receiptNo: no, collectedBy: "Tester", fbTuitionFee: 1000 });
    expect(paid.status).toBe(200);
    // paid / pending statements
    const paidPdf = await pdf(`/api/pdf/fee-statement?studentId=${s.id}&type=paid&heads=tuitionFee`, null);
    expect(isPdf(paidPdf)).toBe(true);
    expect(isPdf(await pdf(`/api/pdf/fee-statement?studentId=${s.id}&type=pending&heads=tuitionFee,sportsFee`, null))).toBe(true);
    expect((await pdf(`/api/pdf/fee-statement?studentId=${s.id}&type=paid&heads=sportsFee`, null)).status).toBe(400);
    expect((await pdf("/api/pdf/fee-statement?studentId=99999999&type=paid&heads=tuitionFee", null)).status).toBe(404);
    // timetables
    const tt = await makeTimetable({ classNum: "1" });
    expect(tt).toBeGreaterThan(0);
    expect(isPdf(await pdf("/api/pdf/timetables?examName=All&classId=All", null))).toBe(true);
    expect((await pdf("/api/pdf/timetables?examName=NoSuchExam&classId=All", null)).status).toBe(400);
    // results + summary need a class; a teacher gets only their own class
    const t = await makeTeacher({ classes: ["2"] });
    const teacher = { cookie: cookieHeader(await mint(teacherSession(t))) };
    expect((await pdf(`/api/pdf/results?timetableId=${tt}&classId=1&section=A`, null)).status).toBe(400); // no marks entered yet
    expect((await pdf(`/api/pdf/results?timetableId=${tt}&classId=1&section=A`, teacher)).status).toBe(403);
    const sum = await fetch(BASE + "/api/pdf/report-card-summary?class=1&section=A", { headers: { cookie: cookieHeader(await superAdminToken()) } });
    expect(sum.status).toBe(200);
    expect(Array.isArray((await sum.json()).rows)).toBe(true);
    expect((await fetch(BASE + "/api/pdf/report-card-summary?class=1&section=A", { headers: teacher })).status).toBe(403);
  });
});
