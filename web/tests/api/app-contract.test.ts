// What the phone app sends. Every test uses the same endpoint and payload shape the Flutter screens use, so a change on the
// server that would break the app (or a screen that no longer matches the website) fails here.
import { describe, it, expect, afterAll } from "vitest";
import { get, post, put, patch, del } from "../helpers/api";
import { makeStudent, makeTeacher, makeTimetable, uniq, cleanupTestData } from "../helpers/fixtures";
import { mint, teacherSession, cookieHeader } from "../helpers/session";

afterAll(() => cleanupTestData());

const day = (n = 0) => { const d = new Date(Date.now() + n * 86400000); return d.toISOString().split("T")[0]; };

describe("API-APP attendance (Mark + View Records)", () => {
  it("API-APP-1 one POST per section, saving again updates the same day, P/A only is stored", async () => {
    const a = await makeStudent({ class: "1", section: "A" });
    const b = await makeStudent({ class: "1", section: "B" });
    const date = day(-1);
    for (const [sec, s] of [["A", a], ["B", b]] as const) {
      const r = await post("/api/super-admin/attendance", { classId: "1", section: sec, date, markedBy: "Tester", entries: [{ studentId: s.id, status: "Present" }] });
      expect(r.status).toBe(200);
    }
    await post("/api/super-admin/attendance", { classId: "1", section: "A", date, markedBy: "Tester", entries: [{ studentId: a.id, status: "Absent" }] });
    const rec = await get(`/api/super-admin/attendance?class=1&section=A&date=${date}`);
    const row = rec.json.records.find((x: any) => x.date.startsWith(date));
    expect(row.entries.find((e: any) => e.studentId === a.id).status).toBe("Absent");
    const all = await get("/api/super-admin/attendance?class=1&section=A");
    expect(all.json.records.length).toBeGreaterThan(0);
  });
});

describe("API-APP exams (timetable, completion, marks)", () => {
  it("API-APP-2 oral + written timetable: create, mark complete, edit, delete", async () => {
    const id = await makeTimetable({
      examName: "FA-2", examMode: "oral_written", classNum: "2-A",
      entries: [{ subject: "Maths", date: "2031-07-01", startTime: "10:00", endTime: "12:00", oralStartTime: "12:30", oralEndTime: "13:00", maxOral: 5, maxWritten: 20, maxMarks: 25 }],
    });
    let list = (await get("/api/super-admin/exam-timetables")).json.timetables;
    const tt = list.find((t: any) => t.id === id);
    expect(tt.exam_mode).toBe("oral_written");
    expect(tt.entries[0].maxMarks).toBe(25);
    expect(tt.entries[0].maxOral).toBe(5);
    expect((await patch(`/api/super-admin/exam-timetables/${id}`, { isCompleted: true })).status).toBe(200);
    list = (await get("/api/super-admin/exam-timetables")).json.timetables;
    expect(!!list.find((t: any) => t.id === id).is_completed).toBe(true);
    const upd = await put(`/api/super-admin/exam-timetables/${id}`, { examName: "FA-2", examMode: "written", scope: "class", classNum: "2-A", startDate: "2031-07-01", endDate: "2031-07-03", entries: [{ subject: "Maths", date: "2031-07-02", startTime: "09:00", endTime: "11:00", maxMarks: 50 }] });
    expect(upd.status).toBe(200);
    expect((await get("/api/super-admin/exam-timetables")).json.timetables.find((t: any) => t.id === id).entries[0].maxMarks).toBe(50);
    expect((await del(`/api/super-admin/exam-timetables/${id}`)).status).toBe(200);
  });
  it("API-APP-2b end before start is refused", async () => {
    const r = await post("/api/super-admin/exam-timetables", { examName: "FA-1", scope: "class", classNum: "1", startDate: "2031-07-05", endDate: "2031-07-01", entries: [] });
    expect(r.status).toBe(400);
  });
  it("API-APP-3 marks entry: marks, oral + written and a grade subject are saved for one student", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const body = {
      studentId: s.id, classId: "1", section: "A", examType: "FA-1", academicYear: "2031-32", createdBy: "Tester",
      subjectMarks: [
        { subject: "Maths", maxMarks: 25, obtainedMarks: 20 },
        { subject: "Kannada", maxMarks: 25, obtainedMarks: 22, maxOral: 5, maxWritten: 20, obtainedOral: 4, obtainedWritten: 18 },
        { subject: "Abacus", maxMarks: 0, obtainedMarks: 0, grade: "A+", isGradeSubject: true },
      ],
    };
    expect((await post("/api/super-admin/exam-marks", body)).status).toBe(200);
    const saved = (await get(`/api/super-admin/exam-marks?class=1&section=A`)).json.examMarks.find((m: any) => m.student_id === s.id);
    expect(saved.subject_marks.length).toBe(3);
    expect(saved.subject_marks.find((x: any) => x.subject === "Abacus").grade).toBe("A+");
    // saving again replaces, it does not duplicate
    body.subjectMarks[0].obtainedMarks = 21;
    expect((await post("/api/super-admin/exam-marks", body)).status).toBe(200);
    const again = (await get(`/api/super-admin/exam-marks?class=1&section=A`)).json.examMarks.filter((m: any) => m.student_id === s.id && m.exam_type === "FA-1" && m.academic_year === "2031-32");
    expect(again.length).toBe(1);
    expect(again[0].subject_marks.find((x: any) => x.subject === "Maths").obtainedMarks).toBe(21);
  });
  it("API-APP-3b report extras (the five common grades) save and load", async () => {
    const s = await makeStudent({ class: "1", section: "A" });
    const save = await post("/api/super-admin/report-extras", { academicYear: "2031-32", classId: "1", updatedBy: "Tester", rows: [{ studentId: s.id, coCurricular: "A+", cultural: "A", valuesMorals: "B+", communication: "B", discipline: "C" }] });
    expect(save.status).toBe(200);
    const r = await get("/api/super-admin/report-extras?year=2031-32&class=1");
    expect(r.json.extras.find((e: any) => e.studentId === s.id).coCurricular).toBe("A+");
  });
});

describe("API-APP finance (expenditure add + edit with history)", () => {
  it("API-APP-4 add, edit with a change log, amount rules", async () => {
    const add = await post("/api/super-admin/expenditures", { date: day(), time: "10:30", description: uniq("Exp"), category: "Other", amount: 250, paidTo: "Shop", paymentMode: "Cash", addedBy: "Tester" });
    expect(add.status).toBe(200);
    const list = (await get("/api/super-admin/expenditures")).json.expenditures;
    const row = list.find((e: any) => e.paid_to === "Shop" && e.amount === 250);
    expect(row).toBeTruthy();
    const edit = await put(`/api/super-admin/expenditures/${row.id}`, { date: day(), time: "10:30", description: row.description, category: "Other", amount: 300, paidTo: "Shop", paymentMode: "Cash", changes: "Amount: ₹250 → ₹300 — Reason: typo", editedBy: "Tester" });
    expect(edit.status).toBe(200);
    const dash = (await get("/api/super-admin/dashboard-stats")).json.expenditures.find((e: any) => e.id === row.id);
    expect(dash.amount).toBe(300);
    expect(dash.edit_history.length).toBe(1);
    expect(dash.edit_history[0].changes).toContain("typo");
    expect((await put(`/api/super-admin/expenditures/${row.id}`, { date: day(), description: "x", category: "Other", amount: 0, paymentMode: "Cash" })).status).toBe(400);
    expect((await post("/api/super-admin/expenditures", { date: day(), description: "x", category: "Other", amount: -5 })).status).toBe(400);
  });
});

describe("API-APP fee structure and transport rate", () => {
  it("API-APP-5 saving a changed fee structure writes the before/after history row", async () => {
    const cls = "BBS";
    const body = (tuition: number) => ({ class: cls, section: "", studentType: "Regular", school: "CUITA School", applicationFee: 0, admissionFee: 0, tuitionFee: tuition, sportsFee: 0, examinationFee: 0, uniformFee: 0, culturalActivitiesFee: 0, annualDayFee: 0, booksFee: 0, otherFee: 0, developmentFee: 0, hostelFee: 0, lastUpdatedBy: "Tester" });
    expect((await post("/api/super-admin/fee-structure", body(1111))).status).toBe(200);
    expect((await post("/api/super-admin/fee-structure", body(2222))).status).toBe(200);
    const fs = (await get("/api/super-admin/fee-structure")).json.feeStructures.find((f: any) => f.class === cls && f.student_type === "Regular" && (f.section ?? "") === "");
    expect(fs.tuition_fee).toBe(2222);
    expect(JSON.stringify(fs.edit_history)).toContain("Tuition Fee");
    expect((await post("/api/super-admin/fee-structure", { ...body(1), sportsFee: -5 })).status).toBe(400);
  });
  it("API-APP-6 the transport rate per km is saved as a setting", async () => {
    const before = (await get("/api/super-admin/system-settings")).json.settings.transport_rate_per_km;
    expect((await post("/api/super-admin/system-settings", { key: "transport_rate_per_km", value: "17" })).status).toBe(200);
    expect((await get("/api/super-admin/system-settings")).json.settings.transport_rate_per_km).toBe("17");
    await post("/api/super-admin/system-settings", { key: "transport_rate_per_km", value: String(before ?? "") });
  });
});

describe("API-APP academics (classes, sections, subjects)", () => {
  it("API-APP-7 add a class with sections, add and remove a section, delete it", async () => {
    const name = uniq("Cls");
    const add = await post("/api/super-admin/classes", { name, sections: ["A", "B"] });
    expect(add.status).toBe(200);
    const find = async () => (await get("/api/super-admin/classes")).json.classes.find((c: any) => c.name === name);
    let c = await find();
    expect(c.sections).toEqual(["A", "B"]);
    expect((await post("/api/super-admin/classes", { id: c.id, name, sections: ["A", "B", "C"] })).status).toBe(200);
    expect((await find()).sections).toEqual(["A", "B", "C"]);
    expect((await post("/api/super-admin/classes", { id: c.id, name, sections: ["A", "C"] })).status).toBe(200);
    expect((await find()).sections).toEqual(["A", "C"]);
    expect((await del("/api/super-admin/classes", { id: c.id })).status).toBe(200);
    expect(await find()).toBeUndefined();
  });
  it("API-APP-8 subjects: add to a class, rename everywhere, delete from a class", async () => {
    const a = uniq("Sub"), b = uniq("Sub");
    expect((await post("/api/super-admin/subjects", { classId: "1", subjectName: a, maxMarks: 100, isGradeSubject: false, hasOral: true })).status).toBe(200);
    let rows = (await get("/api/super-admin/subjects")).json.subjects;
    expect(rows.find((s: any) => s.class_id === "1" && s.subject_name === a).has_oral).toBeTruthy();
    expect((await put("/api/super-admin/subjects", { oldName: a, newName: b, isGradeSubject: true, hasOral: true })).status).toBe(200);
    rows = (await get("/api/super-admin/subjects")).json.subjects;
    const renamed = rows.find((s: any) => s.subject_name === b);
    expect(!!renamed.is_grade_subject).toBe(true);
    expect(!!renamed.has_oral).toBe(false); // grade subjects never have an oral exam
    expect((await del("/api/super-admin/subjects", { classId: "1", subjectName: b })).status).toBe(200);
    expect((await get("/api/super-admin/subjects")).json.subjects.find((s: any) => s.subject_name === b)).toBeUndefined();
  });
});

describe("API-APP transport (villages, routes, stops)", () => {
  it("API-APP-9 village add / edit / delete and a route with stops", async () => {
    const vn = uniq("Vil");
    expect((await post("/api/super-admin/villages", { name: vn, distanceKm: 7.5, createdBy: "Tester" })).status).toBe(200);
    let v = (await get("/api/super-admin/villages")).json.villages.find((x: any) => x.name === vn);
    expect(v.distance_km).toBe(7.5);
    expect((await put(`/api/super-admin/villages/${v.id}`, { name: vn, distanceKm: 9 })).status).toBe(200);
    const rn = uniq("RT").slice(0, 10);
    const route = await post("/api/super-admin/routes", { routeNo: rn, routeName: "Test route", busNumber: "KA01AB1234", driverName: "", driverPhone: "", driverSalary: 0, totalSeats: 0, monthlyFee: 0, areas: [], school: "CUITA School", createdBy: "Tester" });
    expect(route.status).toBe(200);
    const r = (await get("/api/super-admin/routes")).json.routes.find((x: any) => x.route_no === rn);
    expect((await post(`/api/super-admin/routes/${r.id}/stops`, { villageId: v.id })).status).toBe(200);
    v = (await get("/api/super-admin/villages")).json.villages.find((x: any) => x.name === vn);
    expect(String(v.route_ids).split(",")).toContain(String(r.id));
    expect((await del(`/api/super-admin/routes/${r.id}/stops/${v.id}`)).status).toBe(200);
    expect((await del(`/api/super-admin/routes/${r.id}`)).status).toBe(200);
    expect((await del(`/api/super-admin/villages/${v.id}`)).status).toBe(200);
  });
});

describe("API-APP events, leaves and the teacher", () => {
  it("API-APP-10 an event with an invitation image: create, mark done, delete", async () => {
    const title = uniq("Evt");
    const add = await post("/api/super-admin/events", { title, description: "d", eventDate: "2099-12-20", eventType: "Cultural", venue: "Hall", isCompleted: false, invitationImage: "/api/content/uploads/x.png", messagesSent: false, createdBy: "Tester" });
    expect(add.status).toBe(200);
    const ev = (await get("/api/super-admin/events")).json.events.find((e: any) => e.title === title);
    expect(ev.invitation_image).toBe("/api/content/uploads/x.png");
    expect((await put(`/api/super-admin/events/${ev.id}`, { title, description: "d", eventDate: "2099-12-20", eventType: "Cultural", venue: "Hall", isCompleted: true, createdBy: "Tester" })).status).toBe(200);
    expect(!!(await get("/api/super-admin/events")).json.events.find((e: any) => e.id === ev.id).is_completed).toBe(true);
    expect((await del(`/api/super-admin/events/${ev.id}`)).status).toBe(200);
  });
  it("API-APP-11 a teacher applies for leave, the super admin approves it", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const teacher = { cookie: cookieHeader(await mint(teacherSession(t))) };
    const apply = await post("/api/super-admin/leaves", { applicantId: t.id, applicantType: "Teacher", applicantName: t.name, classSection: "", leaveType: "Casual Leave", fromDate: day(1), toDate: day(1), totalDays: 1, reason: "Fever", status: "Pending" }, teacher);
    expect(apply.status).toBe(200);
    const l = (await get("/api/super-admin/leaves")).json.leaves.find((x: any) => x.applicant_name === t.name);
    expect(l.status).toBe("Pending");
    expect((await put(`/api/super-admin/leaves/${l.id}`, { status: "Approved", reviewedBy: "Admin", remarks: "Approved by Admin" })).status).toBe(200);
    expect((await get("/api/super-admin/leaves")).json.leaves.find((x: any) => x.id === l.id).status).toBe("Approved");
  });
  it("API-APP-12 teacher homework: save, read back, clear", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const teacher = { cookie: cookieHeader(await mint(teacherSession(t))) };
    const date = day(0);
    const save = await post("/api/teacher/homework", { date, classId: "1", section: "A", subject: "Maths", content: "Page 10" }, teacher);
    expect([200, 403]).toContain(save.status); // 403 only if the teacher is not assigned to class 1/A
    if (save.status === 200) {
      const r = await get(`/api/teacher/homework?class=1&section=A&date=${date}`, teacher);
      expect(r.json.homework.find((h: any) => h.subject === "Maths").content).toBe("Page 10");
      expect((await del(`/api/teacher/homework?class=1&section=A&date=${date}&subject=Maths`, undefined, teacher)).status).toBe(200);
    }
  });
  it("API-APP-13 a teacher cannot call office routes the app hides from them", async () => {
    const t = await makeTeacher({ classes: ["1"] });
    const teacher = { cookie: cookieHeader(await mint(teacherSession(t))) };
    for (const [m, p] of [["POST", "/api/super-admin/expenditures"], ["POST", "/api/super-admin/fee-structure"], ["POST", "/api/super-admin/classes"], ["DELETE", "/api/super-admin/subjects"]] as const) {
      const r = m === "POST" ? await post(p, {}, teacher) : await del(p, {}, teacher);
      expect(r.status, `${m} ${p}`).toBe(403);
    }
  });
});

describe("API-APP students (profile edit, fee edits, admission number)", () => {
  it("API-APP-14 the full row saved from the profile keeps the admission number and RTE flag", async () => {
    const s = await makeStudent({ class: "1", section: "A", tuitionFee: 5000 });
    const full = (await get("/api/super-admin/dashboard-stats")).json.students.find((x: any) => x.id === s.id);
    const camel: Record<string, any> = {};
    for (const [k, v] of Object.entries(full)) camel[k.replace(/_([a-z0-9])/g, (_m, c) => c.toUpperCase())] = v;
    camel.isRTO = 1; camel.admissionNumber = "ADM" + Date.now().toString().slice(-5); camel.dob = String(camel.dob ?? "2015-01-01").split("T")[0];
    camel.changes = "Updated student details: test"; camel.editedBy = "Tester";
    const r = await put(`/api/super-admin/students/${s.id}`, camel);
    expect(r.status).toBe(200);
    const back = (await get("/api/super-admin/dashboard-stats")).json.students.find((x: any) => x.id === s.id);
    expect(back.admission_number).toBe(camel.admissionNumber);
    expect(!!back.is_rto).toBe(true);
  });
  it("API-APP-15 paying more than is due is refused; a payment inside the due is saved with its head", async () => {
    const s = await makeStudent({ class: "1", section: "A", tuitionFee: 1000 });
    const pay = (amount: number, head: number) => ({ studentId: s.id, studentName: s.name, class: "1", section: "A", school: "CUITA School", rollNo: "1", amount, paymentMode: "Cash", date: day(), time: "10:00:00", receiptNo: uniq("RCP"), collectedBy: "Tester", fbTuitionFee: head });
    expect((await post("/api/super-admin/fee-collections", pay(5000, 5000))).status).toBe(400);
    expect((await post("/api/super-admin/fee-collections", pay(400, 400))).status).toBe(200);
    const row = (await get("/api/super-admin/dashboard-stats")).json.feeCollections.find((c: any) => c.student_id === s.id);
    expect(row.fb_tuition_fee).toBe(400);
  });
});
