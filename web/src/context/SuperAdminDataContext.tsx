"use client";
import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from "react";
import { SUBJECT_GRADES as SUBJECT_GRADES_LIST, subjectGradeOf, schoolDate } from "@/config/school.config";
import { snake2camel, mapStudent, mapExamMark, mapAttendanceRecord } from "@/lib/dataMap";
export { snake2camel, mapStudent, mapExamMark, mapAttendanceRecord };

// ── Types ─────────────────────────────────────────────────────────────────────
export interface CurrentUser { name: string; role: "super_admin" | "accountant" | "teacher" | "parent"; teacherDbId?: number; staffDbId?: number; parentPhone?: string; parentChildId?: number; parentSiblingCount?: number; }
export interface EditHistoryEntry { timestamp: string; editedBy: string; changes: string; }
export interface StudentFees {
  applicationFee: number; applicationFeeDiscount: number;
  admissionFee: number; admissionFeeDiscount: number;
  tuitionFee: number; tuitionFeeDiscount: number;
  vanFee: number; vanFeeDiscount: number;
  hostelFee: number; hostelFeeDiscount: number;
  hostelFromDate: string; hostelToDate: string;
  sportsFee: number; sportsFeeDiscount: number;
  examinationFee: number; examinationFeeDiscount: number;
  uniformFee: number; uniformFeeDiscount: number;
  culturalActivitiesFee: number; culturalActivitiesFeeDiscount: number;
  annualDayFee: number; annualDayFeeDiscount: number;
  booksFee: number; booksFeeDiscount: number;
  developmentFee: number; developmentFeeDiscount: number;
  previousYearPending: number; previousYearPendingDiscount: number;
  otherFee: number; otherFeeDiscount: number;
}
export interface CustomFee { id: string; name: string; amount: number; discount: number; }
export interface FeeEdit { timestamp: string; editedBy: string; field: string; oldValue: number; newValue: number; reason: string; }
export interface StudentDocuments {
  birthCertificate: boolean; oldTC: boolean; aadharCard: boolean; panCard: boolean; drudikarana?: boolean;
  birthCertificateFile?: string; oldTCFile?: string; aadharCardFile?: string; panCardFile?: string; drudikaranaFile?: string;
  tcUploadDate?: string; aadharUploadDate?: string; drudikaranaUploadDate?: string;
}
export interface FeePaymentBreakdown {
  applicationFeePaid: number; tuitionFeePaid: number; vanFeePaid: number;
  hostelFeePaid: number; developmentFeePaid: number; previousYearPendingPaid: number;
  otherFeePaid: number;
  admissionFeePaid: number; sportsFeePaid: number; examinationFeePaid: number; uniformFeePaid: number;
  culturalActivitiesFeePaid: number; annualDayFeePaid: number; booksFeePaid: number;
}
export interface Student {
  id: number; studentId?: string; rollNo: string; satsNumber?: string; regNo: string; admissionNumber: string; name: string;
  class: string; section: string; school: string; studentType: "Regular" | "New Admission";
  dob: string; age: number; gender: string; fatherName: string; motherName: string;
  fatherPhone: string; motherPhone: string; admissionYear: string; dateOfAdmission: string;
  aadhaar?: string; pincode?: string; caste?: string; village?: string; taluk?: string; city?: string;
  fatherAadhaar?: string;   // father's Aadhaar (optional)
  penNumber?: string; otherDetails?: string;   // Permanent Education Number (digits, up to 11) and a free-text note
  // Kannada versions printed on the Kannada government certificates (nameKn ... districtKn); empty until someone saves them.
  nameKn?: string; fatherNameKn?: string; motherNameKn?: string; villageKn?: string; talukKn?: string; districtKn?: string;
  fees: StudentFees; customFees: CustomFee[]; feesPaid: number; feeEdits?: FeeEdit[];
  hasTransport: boolean; hasHostel: boolean; isRTO: boolean;
  // 4th/5th student who follows Navodaya academics (finance stays with their own class).
  hasNavodaya: boolean;
  transportRouteId?: number | null; dropPoint?: string;
  // The drop-point village. It decides the route: the server sets transportRouteId from it.
  dropVillageId?: number | null;
  documents: StudentDocuments;
  editHistory: EditHistoryEntry[];
  isActive: boolean;
  createdBy: string; createdAt: string; lastEditedBy: string; lastEditedAt: string;
  // Only populated for Parent-scoped fetches — the current homeroom teacher for this student's class+section, if any.
  classTeacherName?: string | null;
  fatherHasLogin: boolean;
}
export interface Teacher {
  id: number; teacherId: string; name: string; subject: string; subjects: string[]; qualification: string;
  experience: number; phone: string; email: string; joiningDate: string; salary: number;
  address: string; school: string; classes: string[];
  classTeacherFor: { classId: string; section: string }[];
  editHistory: EditHistoryEntry[];
  createdBy: string; createdAt: string; lastEditedBy: string; lastEditedAt: string;
  hasLogin: boolean;
}
export interface Staff {
  id: number; staffId: string; name: string;
  role: string;
  phone: string; email?: string; joiningDate: string; salary: number; address: string;
  assignedTo?: string; school?: string;
  editHistory: EditHistoryEntry[];
  createdBy: string; createdAt: string; lastEditedBy: string; lastEditedAt: string;
  hasLogin: boolean;
}
export interface RouteStop { name: string; distanceKm: number }
export interface Route {
  id: number; routeNo: string; routeName: string; busNumber: string;
  driverName: string; driverPhone: string; driverSalary: number;
  totalSeats: number; occupiedSeats: number; monthlyFee: number; areas: RouteStop[];
  school: string;
  editHistory: EditHistoryEntry[];
  createdBy: string; createdAt: string; lastEditedBy: string; lastEditedAt: string;
}
// Independent village master list — a village can be a stop on several
// routes at once (routeIds), or none. Named distinctly from Student.village
// (an unrelated free-text home address field) to avoid confusion.
export interface Village {
  id: number; name: string; distanceKm: number; routeIds: number[]; school: string;
  createdBy: string; createdAt: string;
}
export interface FeeCollection {
  id: number; studentId: number; studentName: string; class: string; section: string;
  school: string; rollNo: string; admissionNumber?: string;
  date: string; time: string; receiptNo: string; amount: number;
  fbTuitionFee: number; fbApplicationFee: number; fbVanFee: number;
  fbHostelFee: number; fbDevelopmentFee: number;
  fbPreviousYearPending: number; fbOther: number;
  fbAdmissionFee: number; fbSportsFee: number; fbExaminationFee: number; fbUniformFee: number;
  fbCulturalActivitiesFee: number; fbAnnualDayFee: number; fbBooksFee: number;
  paymentMode: string; collectedBy: string; remarks?: string;
}
export interface ExpenditureRecord {
  id: number; date: string; time: string; description: string; category: string;
  amount: number; paidTo?: string; paymentMode: string; addedBy: string;
  receiptNo?: string; remarks?: string; editHistory: EditHistoryEntry[];
}
export interface SchoolEvent {
  id: number; title: string; description: string; eventDate: string; eventType: string;
  venue: string; invitationImage?: string; isCompleted: boolean; messagesSent: boolean;
  createdBy: string; createdAt: string;
  // Which class-sections' parents see it. Empty = All (every parent). Staff always see every event.
  audience?: { classId: string; section: string }[];
  // all = everyone, classes = parents of `audience` only, staff = no parent (Teachers/Staff only)
  audienceType?: "all" | "classes" | "staff";
  // one video (played and downloaded through /api/media); removed 7 days after the event is marked Completed
  video?: import("@/components/shared/MediaKit").MediaInfo | null;
  videoId?: number | null;
}
export interface AdmissionEnquiry {
  id: number; studentName: string; parentName: string; phone: string;
  classApplyingFor: string | null; status: string; createdAt: string;
}
export interface ExamTimetableEntry { id: number; subject: string; date: string; startTime: string; endTime: string; oralStartTime?: string | null; oralEndTime?: string | null; maxMarks?: number; maxOral?: number | null; maxWritten?: number | null; }
export interface ExamTimetable {
  id: number; examName: string; examMode?: "written" | "oral_written"; scope: string; classNum: string;
  startDate: string; endDate: string; createdBy: string; createdAt: string;
  entries: ExamTimetableEntry[];
  isCompleted?: boolean;
}
export interface AttendanceEntry { id: number; studentId: number; status: string; }
export interface AttendanceRecord {
  id: number; date: string; classId: string; section: string; markedBy: string; markedAt: string;
  entries: AttendanceEntry[];
}
export interface LeaveApplication {
  id: number; applicantId: number; applicantType: string; applicantName: string;
  classSection?: string; leaveType: string; fromDate: string; toDate: string;
  totalDays: number; reason: string; status: string;
  /** "Full Day", "Session 1" or "Session 2" (a half day) */
  leaveSession?: string;
  appliedAt: string; reviewedBy?: string; reviewedAt?: string; remarks?: string;
}
export interface ClassFeeStructure {
  id: string; school: string; class: string; section: string; studentType: string;
  applicationFee: number; admissionFee: number; tuitionFee: number;
  sportsFee: number; examinationFee: number; uniformFee: number; culturalActivitiesFee: number;
  annualDayFee: number; hostelFee: number;
  booksFee: number; otherFee: number;
  developmentFee: number;
  lastUpdatedBy: string; lastUpdatedAt: string;
  editHistory: EditHistoryEntry[];
}
// Oral + written subjects also carry the split; maxMarks / obtainedMarks stay the totals (oral + written),
// so anything that only knows totals keeps working. The split is null/absent for total-only marks.
export interface SubjectMark {
  subject: string; maxMarks: number; obtainedMarks: number; grade?: string; isGradeSubject?: boolean;
  /** "Ab": absent for this subject (counted as 0 marks); for an oral + written subject: absent for both parts */
  absent?: boolean;
  /** oral + written subject: absent for that part only (it counts 0, the other part as marked) */
  absentOral?: boolean; absentWritten?: boolean;
  maxOral?: number | null; maxWritten?: number | null; obtainedOral?: number | null; obtainedWritten?: number | null;
}
export interface StudentExamMark {
  id: number; studentId: number; classId: string; section: string;
  examType: string; academicYear: string; createdBy: string; createdAt: string;
  subjects: SubjectMark[];
  subjectMarks?: SubjectMark[]; // alias for DB compat
  unsent?: number;              // 1 while the saved marks have not been sent to the parent ("Send marks to Parent")
  sentAt?: string | null;
}
// Exam types are now admin-configurable (stored in exam_types table), so any
// configured name is valid — kept as a string alias for back-compat with casts.
export type ExamType = string;

// ── Helpers ───────────────────────────────────────────────────────────────────


// Academic scope for a student: a Navodaya-flagged 4th/5th student follows the
// Navodaya class's academics (subjects/exams/marks/results/hall tickets/attendance),
// while their `class` field (and thus finance) stays 4th/5th.
export const NAVODAYA_CLASS_ID = "navodaya";
export function resolveAcademicScope(
  student: Pick<Student, "class" | "section" | "hasNavodaya">,
  navodayaSection: string,
): { classId: string; section: string } {
  return student.hasNavodaya
    ? { classId: NAVODAYA_CLASS_ID, section: navodayaSection }
    : { classId: student.class, section: student.section };
}

export function mapTeacher(raw: Record<string, unknown>): Teacher {
  const t = snake2camel(raw) as any;
  return { ...t, classes: t.classes || [], subjects: t.subjects || [], classTeacherFor: t.classTeacherFor || [], editHistory: t.editHistory || [], salary: Number(t.salary) || 0, hasLogin: !!t.hasLogin };
}
function mapStaff(raw: Record<string, unknown>): Staff {
  const s = snake2camel(raw) as any;
  return { ...s, editHistory: s.editHistory || [], salary: Number(s.salary) || 0, hasLogin: !!s.hasLogin };
}
function mapRoute(raw: Record<string, unknown>): Route {
  const r = snake2camel(raw) as any;
  return {
    ...r,
    // Overwritten right after load by deriving from the villages list — this
    // default only matters before that derivation step runs.
    areas: r.areas || [],
    editHistory: r.editHistory || [],
    occupiedSeats: Number(r.occupiedSeats) || 0,
  };
}
function mapVillage(raw: Record<string, unknown>): Village {
  const v = snake2camel(raw) as any;
  // routeIds arrives as a comma-joined string (SQL GROUP_CONCAT), or null/undefined if unattached.
  const routeIds = v.routeIds
    ? String(v.routeIds).split(",").map((s: string) => Number(s)).filter((n: number) => !isNaN(n))
    : [];
  return { ...v, distanceKm: Number(v.distanceKm) || 0, routeIds };
}
function mapFeeCollection(raw: Record<string, unknown>): FeeCollection {
  const f = snake2camel(raw) as any;
  return { ...f, amount: Number(f.amount) || 0, date: String(f.date || "").split("T")[0] };
}
function mapExpenditure(raw: Record<string, unknown>): ExpenditureRecord {
  const e = snake2camel(raw) as any;
  return { ...e, amount: Number(e.amount) || 0, editHistory: e.editHistory || [] };
}
function mapEvent(raw: Record<string, unknown>): SchoolEvent {
  const e = snake2camel(raw) as any;
  return { ...e, isCompleted: !!e.isCompleted, messagesSent: !!e.messagesSent };
}
function mapEnquiry(raw: Record<string, unknown>): AdmissionEnquiry {
  return snake2camel(raw) as any;
}
function mapTimetable(raw: Record<string, unknown>): ExamTimetable {
  const t = snake2camel(raw) as any;
  return { ...t, entries: (t.entries || []).map((e: any) => ({ ...e, startTime: e.startTime || e.start_time || "09:00", endTime: e.endTime || e.end_time || "12:00" })) };
}
function mapLeave(raw: Record<string, unknown>): LeaveApplication {
  const l = snake2camel(raw) as any;
  return { ...l, totalDays: Number(l.totalDays) || 1 };
}
function mapFeeStructure(raw: Record<string, unknown>): ClassFeeStructure {
  const f = snake2camel(raw) as any;
  return { ...f, editHistory: f.editHistory || [] };
}

export function calcFeePaymentBreakdown(studentId: number, feeCollections: FeeCollection[]): FeePaymentBreakdown {
  const cols = feeCollections.filter(c => c.studentId === studentId);
  return {
    applicationFeePaid:      cols.reduce((s,c)=>s+(c.fbApplicationFee||0),0),
    tuitionFeePaid:          cols.reduce((s,c)=>s+(c.fbTuitionFee||0),0),
    vanFeePaid:              cols.reduce((s,c)=>s+(c.fbVanFee||0),0),
    hostelFeePaid:           cols.reduce((s,c)=>s+(c.fbHostelFee||0),0),
    developmentFeePaid:      cols.reduce((s,c)=>s+(c.fbDevelopmentFee||0),0),
    previousYearPendingPaid: cols.reduce((s,c)=>s+(c.fbPreviousYearPending||0),0),
    otherFeePaid:            cols.reduce((s,c)=>s+(c.fbOther||0),0),
    admissionFeePaid:        cols.reduce((s,c)=>s+(c.fbAdmissionFee||0),0),
    sportsFeePaid:           cols.reduce((s,c)=>s+(c.fbSportsFee||0),0),
    examinationFeePaid:      cols.reduce((s,c)=>s+(c.fbExaminationFee||0),0),
    uniformFeePaid:          cols.reduce((s,c)=>s+(c.fbUniformFee||0),0),
    culturalActivitiesFeePaid: cols.reduce((s,c)=>s+(c.fbCulturalActivitiesFee||0),0),
    annualDayFeePaid:        cols.reduce((s,c)=>s+(c.fbAnnualDayFee||0),0),
    booksFeePaid:            cols.reduce((s,c)=>s+(c.fbBooksFee||0),0),
  };
}

export { calcStudentTotalFee } from "@/lib/feeCalc";

// Kept as fallback defaults — actual values load from DB
export { SCHOOL_LIST } from "@/config/school.config";
export const EXPENDITURE_CATEGORIES = ["Staff & Salary", "Infrastructure", "Transport", "Utilities", "Stationery & Supplies", "Events & Activities", "Maintenance & Repair", "IT & Technology", "Other"];

export type SchoolItem = { id: number; name: string; schoolType: string };
export const DEFAULT_SUBJECTS_BY_CLASS: Record<string, string[]> = {
  BBS: ["Drawing", "Activity", "Rhymes", "Games"],
  LKG: ["Drawing", "Activity", "Rhymes", "Games"],
  UKG: ["Drawing", "Activity", "Rhymes", "Games"],
  "1": ["Kannada", "English", "Hindi", "Maths", "Science", "Social Science", "Abacus", "Spoken English"],
  "2": ["Kannada", "English", "Hindi", "Maths", "Science", "Social Science", "Abacus", "Spoken English"],
  "3": ["Kannada", "English", "Hindi", "Maths", "Science", "Social Science", "Computer", "Abacus", "Drawing", "Spoken English"],
  "4": ["Kannada", "English", "Hindi", "Maths", "Science", "Social Science", "Computer", "Abacus", "Drawing", "Spoken English"],
  "5": ["Kannada", "English", "Hindi", "Maths", "Science", "Social Science", "Spoken English", "Drawing", "Vedic Maths", "Computer"],
};

export const GRADE_SUBJECTS_BY_CLASS: Record<string, string[]> = {
  BBS: [], LKG: [], UKG: [],
  "1": ["Abacus", "Spoken English"],
  "2": ["Abacus", "Spoken English"],
  "3": ["Computer", "Abacus", "Drawing", "Spoken English"],
  "4": ["Computer", "Abacus", "Drawing", "Spoken English"],
  "5": ["Spoken English", "Drawing", "Vedic Maths", "Computer"],
};

export type MasterSubjectType = 'marks' | 'grade';
export interface MasterSubject { name: string; type: MasterSubjectType; isDefault?: boolean; hasOral?: boolean; }
const _gradePool = new Set(Object.values(GRADE_SUBJECTS_BY_CLASS).flat());
export const INITIAL_MASTER_SUBJECTS: MasterSubject[] = (() => {
  const seen = new Set<string>(); const list: MasterSubject[] = [];
  Object.values(DEFAULT_SUBJECTS_BY_CLASS).flat().forEach(name => {
    if (!seen.has(name)) { seen.add(name); list.push({ name, type: _gradePool.has(name) ? 'grade' : 'marks' }); }
  });
  return list;
})();

export { SUBJECT_GRADES } from "@/config/school.config";
export type SubjectGrade = typeof SUBJECT_GRADES_LIST[number];

export function getSubjectGrade(pct: number): SubjectGrade {
  return subjectGradeOf(pct) as SubjectGrade;   // the scale lives in config/school.config.ts
}

export type ClassItem = { id: string; name: string; sections: string[] };

// ── Context ───────────────────────────────────────────────────────────────────
interface SuperAdminDataCtx {
  currentUser: CurrentUser;
  students: Student[]; inactiveStudents: Student[]; teachers: Teacher[]; staffs: Staff[]; routes: Route[]; villages: Village[];
  feeCollections: FeeCollection[]; expenditureRecords: ExpenditureRecord[];
  events: SchoolEvent[]; enquiries: AdmissionEnquiry[]; timetables: ExamTimetable[];
  attendanceRecords: AttendanceRecord[]; examMarks: StudentExamMark[];
  leaveApplications: LeaveApplication[]; feeStructures: ClassFeeStructure[];
  // Only populated when currentUser.role === "teacher" — the class IDs this teacher is assigned to teach.
  assignedClasses: string[];
  classList: ClassItem[];
  addClass: (name: string, sections: string[]) => Promise<void>;
  updateClass: (id: string, name: string, sections: string[]) => Promise<void>;
  removeClass: (id: string) => Promise<void>;
  examTypesList: string[];
  addExam: (name: string) => Promise<void>;
  renameExam: (oldName: string, newName: string) => Promise<void>;
  deleteExam: (name: string) => Promise<void>;
  schools: string[];
  schoolList: SchoolItem[];
  leaveTypes: string[];
  eventTypes: string[];
  expenditureCategories: string[];
  feePaymentModes: string[];
  expensePaymentModes: string[];
  academicYear: string;
  institutionName: string;
  transportRatePerKm: number;
  updateTransportRatePerKm: (rate: number) => Promise<void>;
  upiAccounts: { id: number; label: string; schoolName: string }[];
  staffRoles: string[];
  subjectsByClass: Record<string, string[]>;
  gradeSubjectsByClass: Record<string, string[]>;
  subjectMaxMarksByClass: Record<string, Record<string, number>>;
  completedTimetableIds: number[];
  loading: boolean; error: string | null; saveError: string | null;
  /** Heading of the error toast — "Save failed" unless the action names its own (e.g. a delete). */
  saveErrorTitle: string;
  refreshAll: () => void;
  clearSaveError: () => void;
  // Subjects
  masterSubjects: MasterSubject[];
  oralSubjects: string[];   // subjects with Oral = Yes (same in every class)
  addMasterSubject: (name: string, type: MasterSubjectType, hasOral?: boolean) => void;
  removeMasterSubject: (name: string) => void;
  updateMasterSubject: (oldName: string, newName: string, newType: MasterSubjectType, hasOral?: boolean) => void;
  addSubject: (classNum: string, subject: string) => void;
  addSubjectWithConfig: (classNum: string, subject: string, maxMarks: number, isGrade: boolean) => void;
  removeSubject: (classNum: string, subject: string) => void;
  setSubjectMaxMark: (classNum: string, subject: string, maxMarks: number) => void;
  toggleGradeSubject: (classNum: string, subject: string, isGrade: boolean) => void;
  // Timetable complete
  markTimetableComplete: (id: number, completed: boolean) => void;
  // Students
  addStudent: (s: Omit<Student, "id"|"editHistory"|"createdBy"|"createdAt"|"lastEditedBy"|"lastEditedAt">) => Promise<{ id: number; studentId: string }>;
  updateStudent: (id: number, data: Partial<Student>, changes?: string) => Promise<void>;
  deleteStudent: (id: number) => Promise<void>;
  deactivateStudent: (id: number) => Promise<void>;
  activateStudent: (id: number) => Promise<void>;
  loadInactiveStudents: () => Promise<void>;
  generateParentPassword: (studentId: number) => Promise<{ username: string; password: string }>;
  uploadDocument: (studentId: number, field: string, fileName: string) => void;
  // Teachers
  addTeacher: (t: Omit<Teacher, "id"|"editHistory"|"createdBy"|"createdAt"|"lastEditedBy"|"lastEditedAt">) => Promise<{ id: number; teacherId: string } | undefined>;
  updateTeacher: (id: number, data: Partial<Teacher>, changes?: string) => Promise<void>;
  deleteTeacher: (id: number) => Promise<void>;
  generateTeacherPassword: (id: number) => Promise<{ username: string; password: string } | undefined>;
  // Staff
  addStaff: (s: Omit<Staff, "id"|"editHistory"|"createdBy"|"createdAt"|"lastEditedBy"|"lastEditedAt">) => Promise<{ id: number; staffId: string } | undefined>;
  updateStaff: (id: number, data: Partial<Staff>, changes?: string) => Promise<void>;
  deleteStaff: (id: number) => Promise<void>;
  generateStaffPassword: (id: number) => Promise<{ username: string; password: string } | undefined>;
  // Routes
  addRoute: (r: Omit<Route, "id"|"occupiedSeats"|"editHistory"|"createdBy"|"createdAt"|"lastEditedBy"|"lastEditedAt">) => Promise<void>;
  updateRoute: (id: number, data: Partial<Route>, changes?: string) => Promise<void>;
  deleteRoute: (id: number) => Promise<void>;
  // Villages — independent master list; a village is a stop on at most one route.
  // addStopToRoute moves a village (and its students) to that route.
  addVillage: (name: string, distanceKm: number) => Promise<void>;
  updateVillage: (id: number, data: Partial<Pick<Village, "name"|"distanceKm">>) => Promise<void>;
  deleteVillage: (id: number) => Promise<void>;
  // Academic scope resolver (Navodaya-flagged 4th/5th students follow the Navodaya class).
  academicScopeOf: (student: Pick<Student, "class"|"section"|"hasNavodaya">) => { classId: string; section: string };
  // Delete all of a student's marks + attendance entries (used when switching academic stream).
  resetStudentAcademics: (studentId: number) => Promise<void>;
  // returns how many students moved with the village (0 when it was not on another route)
  addStopToRoute: (routeId: number, villageId: number) => Promise<number>;
  removeStopFromRoute: (routeId: number, villageId: number) => Promise<void>;
  // Fee Collections
  addFeeCollection: (fc: Omit<FeeCollection, "id">) => Promise<void>;
  // Expenditures
  addExpenditure: (e: Omit<ExpenditureRecord, "id"|"editHistory">) => Promise<void>;
  updateExpenditure: (id: number, data: Partial<ExpenditureRecord>, changes?: string) => Promise<void>;
  // Events
  addEvent: (e: Omit<SchoolEvent, "id"|"createdAt">) => Promise<void>;
  updateEvent: (id: number, data: Partial<SchoolEvent>) => Promise<void>;
  deleteEvent: (id: number) => Promise<void>;
  // Admission Enquiries
  updateEnquiryStatus: (id: number, status: string) => Promise<void>;
  deleteEnquiry: (id: number) => Promise<void>;
  // Timetables
  addTimetable: (t: Omit<ExamTimetable, "id"|"createdAt">) => Promise<void>;
  updateTimetable: (id: number, data: Partial<ExamTimetable>) => Promise<void>;
  deleteTimetable: (id: number) => Promise<void>;
  // Attendance
  saveAttendance: (classId: string, section: string, date: string, entries: { studentId: number; status: string }[], teacherId?: number) => Promise<void>;
  // Exam Marks
  saveExamMarks: (data: Omit<StudentExamMark, "id"|"createdAt">, teacherId?: number) => Promise<void>;
  addExamMark: (data: Omit<StudentExamMark, "id"|"createdAt">, teacherId?: number) => Promise<void>;
  updateExamMark: (id: number, subjects: SubjectMark[]) => Promise<void>;
  deleteExamMark: (id: number) => Promise<void>;
  /** Send the unsent marks of one class/section/exam to the parents (super admin / accountant). Returns how many students were sent. */
  sendMarksToParent: (p: { classId: string; section: string; examType: string; academicYear: string }) => Promise<number>;
  // Leaves
  addLeave: (l: Omit<LeaveApplication, "id"|"appliedAt">) => Promise<void>;
  updateLeaveStatus: (id: number, status: string, reviewedBy: string, remarks?: string) => Promise<void>;
  deleteLeave: (id: number) => Promise<void>;
  // Fee Structure
  saveFeeStructure: (fs: ClassFeeStructure, changes?: string) => Promise<void>;
}

const Ctx = createContext<SuperAdminDataCtx | null>(null);

export function useSchoolData() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSchoolData must be inside SuperAdminDataProvider");
  return ctx;
}

// Shown when an action targets a row whose id is still a pending optimistic
// placeholder (negative — see the various tempId = -Date.now() sites below),
// i.e. the create request for that row hasn't come back from the server yet.
const PENDING_SAVE_MESSAGE = "This item is still saving — please wait a moment and try again.";

async function fetchJSON(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Fetch error: ${url} (${res.status})`);
  return res.json();
}

async function apiPost(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw await failure(res, `API error: ${url}`);
  return res.json();
}

// A browser holds one login. If another account (a teacher, say) signed in on a second tab, this admin screen
// keeps showing but the server sees the other account: say that, instead of a bare "Not allowed".
async function failure(res: Response, fallback: string): Promise<Error> {
  const err = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    try {
      const me = await fetch("/api/auth/me", { cache: "no-store" });
      const d = me.ok ? await me.json() : null;
      if (!d || !["superadmin", "accountant"].includes(d.role)) {
        return new Error(d ? `You are now signed in as a different account (${d.role}) in this browser. Log out and log in again as admin.` : "Your session has ended. Please log in again.");
      }
    } catch { /* offline: fall through to the server message */ }
  }
  return new Error(err.error || fallback);
}

async function apiPut(url: string, body: unknown) {
  const res = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw await failure(res, `API error: ${url}`);
  return res.json();
}

async function apiDelete(url: string, body?: unknown) {
  const res = await fetch(url, body === undefined
    ? { method: "DELETE" }
    : { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw await failure(res, `Delete error: ${url}`);
  return res.json();
}

async function apiPatch(url: string, body: unknown) {
  const res = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw await failure(res, `API error: ${url}`);
  return res.json();
}

export function SuperAdminDataProvider({ children, currentUser }: { children: ReactNode; currentUser?: CurrentUser }) {
  const resolvedUser: CurrentUser = currentUser || { name: "Super Admin", role: "super_admin" };
  const actorName = resolvedUser.name;
  const [students,          setStudents]          = useState<Student[]>([]);
  const [inactiveStudents,  setInactiveStudents]  = useState<Student[]>([]);
  const [assignedClasses,   setAssignedClasses]   = useState<string[]>([]);
  const studentsRef = useRef<Student[]>([]);
  useEffect(() => { studentsRef.current = students; }, [students]);
  const [teachers,          setTeachers]          = useState<Teacher[]>([]);
  const [staffs,            setStaffs]            = useState<Staff[]>([]);
  const [routes,            setRoutes]            = useState<Route[]>([]);
  const [villages,          setVillages]          = useState<Village[]>([]);
  const villagesRef = useRef<Village[]>([]);
  useEffect(() => { villagesRef.current = villages; }, [villages]);
  const [feeCollections,    setFeeCollections]    = useState<FeeCollection[]>([]);
  const [expenditureRecords,setExpenditureRecords]= useState<ExpenditureRecord[]>([]);
  const [events,            setEvents]            = useState<SchoolEvent[]>([]);
  const [enquiries,         setEnquiries]         = useState<AdmissionEnquiry[]>([]);
  const [timetables,        setTimetables]        = useState<ExamTimetable[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [examMarks,         setExamMarks]         = useState<StudentExamMark[]>([]);
  const [leaveApplications, setLeaveApplications] = useState<LeaveApplication[]>([]);
  const [feeStructures,     setFeeStructures]     = useState<ClassFeeStructure[]>([]);
  const [classList,    setClassList]    = useState<ClassItem[]>([]);
  const [examTypesList,setExamTypesList]= useState<string[]>([]);
  const [schools,      setSchools]      = useState<string[]>([]);
  const [schoolList,   setSchoolList]   = useState<SchoolItem[]>([]);
  const [leaveTypes,   setLeaveTypes]   = useState<string[]>([]);
  const [eventTypes,   setEventTypes]   = useState<string[]>([]);
  const [expenditureCategories,setExpenditureCategories] = useState<string[]>([]);
  const [feePaymentModes,  setFeePaymentModes]  = useState<string[]>([]);
  const [expensePaymentModes,setExpensePaymentModes] = useState<string[]>([]);
  const [academicYear, setAcademicYear] = useState<string>("");
  const [institutionName, setInstitutionName] = useState<string>("");
  const [transportRatePerKm, setTransportRatePerKm] = useState<number>(0);
  const [upiAccounts,  setUpiAccounts]  = useState<{ id: number; label: string; schoolName: string }[]>([]);
  const [staffRoles,   setStaffRoles]   = useState<string[]>([]);
  const [masterSubjects, setMasterSubjects] = useState<MasterSubject[]>([]);
  const [oralSubjects, setOralSubjects] = useState<string[]>([]);
  const oralRef = useRef<string[]>([]);
  oralRef.current = oralSubjects;
  const [subjectsByClass, setSubjectsByClass] = useState<Record<string, string[]>>({});
  const [gradeSubjectsByClass, setGradeSubjectsByClass] = useState<Record<string, string[]>>({});
  const [subjectMaxMarksByClass, setSubjectMaxMarksByClass] = useState<Record<string, Record<string, number>>>({});
  const [completedTimetableIds, setCompletedTimetableIds] = useState<number[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState<string | null>(null);
  const [saveErrorState, setSaveErrorState] = useState<{ message: string; title: string } | null>(null);
  const setSaveError = useCallback((message: string | null, title = "Save failed") =>
    setSaveErrorState(message ? { message, title } : null), []);
  const saveError = saveErrorState?.message ?? null;
  const saveErrorTitle = saveErrorState?.title ?? "Save failed";
  const clearSaveError = () => setSaveErrorState(null);

  // `silent` is used for background refreshes (polling / tab refocus) so the
  // full-screen "Connecting to database…" banner doesn't flash on every refresh —
  // only the very first load and the manual Retry button show it.
  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      let loginEnded = false;
      const safeGet = (url: string) => fetchJSON(url).catch((e: Error) => {
        if (/\((401|403)\)/.test(String(e?.message))) loginEnded = true;
        return {};
      });
      // Teachers and parents may not read these lists (the server answers 403, which used to show the "login ended" banner)
      const officeOnly = (load: () => Promise<any>) => (resolvedUser.role === "teacher" || resolvedUser.role === "parent") ? Promise.resolve({}) : load();
      const isTeacher  = resolvedUser.role === "teacher" && !!resolvedUser.teacherDbId;
      const isParent   = resolvedUser.role === "parent" && !!resolvedUser.parentChildId;
      const teacherQS  = isTeacher ? `?teacherId=${resolvedUser.teacherDbId}` : "";
      // Attendance and exam-marks use differently-cased query params for the same
      // student-level scope (pre-existing inconsistency between the two routes).
      const attendanceQS = isParent ? `?studentId=${resolvedUser.parentChildId}` : teacherQS;
      const examMarksQS  = isParent ? `?student_id=${resolvedUser.parentChildId}` : teacherQS;
      const [
        stats, evts, enq, tt, att, marks, leaves, fs,
        subjectsRes, classesRes, examTypesRes,
        schoolsRes, leaveTypesRes, eventTypesRes,
        expCatsRes, payModesRes, settingsRes, upiRes, staffRolesRes,
        villagesRes,
      ] = await Promise.all([
        safeGet("/api/super-admin/dashboard-stats"),
        safeGet("/api/super-admin/events"),
        officeOnly(() => safeGet("/api/super-admin/enquiries")),
        safeGet("/api/super-admin/exam-timetables"),
        safeGet(`/api/super-admin/attendance${attendanceQS}`),
        safeGet(`/api/super-admin/exam-marks${examMarksQS}`),
        safeGet("/api/super-admin/leaves"),
        safeGet("/api/super-admin/fee-structure"),
        safeGet("/api/super-admin/subjects"),
        safeGet("/api/super-admin/classes"),
        safeGet("/api/super-admin/exam-types"),
        safeGet("/api/super-admin/schools"),
        safeGet("/api/super-admin/leave-types"),
        safeGet("/api/super-admin/event-types"),
        officeOnly(() => safeGet("/api/super-admin/expenditure-categories")),
        safeGet("/api/super-admin/payment-modes"),
        safeGet("/api/super-admin/system-settings"),
        safeGet("/api/super-admin/upi-accounts"),
        officeOnly(() => safeGet("/api/super-admin/staff-roles")),
        safeGet("/api/super-admin/villages"),
      ]);

      if (isTeacher) {
        const studentsRes = await safeGet(`/api/teacher/students?teacherId=${resolvedUser.teacherDbId}`);
        setStudents((studentsRes.students || []).map(mapStudent));
        setAssignedClasses(studentsRes.assignedClasses || []);
      } else if (isParent) {
        const studentsRes = await safeGet(`/api/parent/students?phone=${resolvedUser.parentPhone}&studentId=${resolvedUser.parentChildId}`);
        const child = (studentsRes.students || []).map(mapStudent);
        setStudents(child);
        setAssignedClasses(child.length > 0 ? [child[0].class] : []);
      } else {
        setStudents((stats.students || []).map(mapStudent));
        setAssignedClasses([]);
      }
      setTeachers((stats.teachers || []).map(mapTeacher));
      setStaffs((stats.staffs || []).map(mapStaff));
      if (loginEnded) setError("Your login for this portal has ended (or another account signed in here). Please log out and log in again.");
      // Villages are an independent list now (own table) — a route's `areas` is
      // derived here by filtering villages whose routeIds include this route
      // (a village can be a stop on several routes), so every existing
      // consumer that reads route.areas keeps working unchanged.
      const loadedVillages = ((villagesRes as any).villages || []).map(mapVillage);
      const loadedRoutes = (stats.routes || []).map(mapRoute).map((r: Route) => ({
        ...r,
        areas: loadedVillages.filter((v: Village) => v.routeIds.includes(r.id)).map((v: Village) => ({ name: v.name, distanceKm: v.distanceKm })),
      }));
      setVillages(loadedVillages);
      setRoutes(loadedRoutes);
      setFeeCollections((stats.feeCollections || []).map(mapFeeCollection));
      setExpenditureRecords((stats.expenditures || []).map(mapExpenditure));
      setEvents((evts.events || []).map(mapEvent));
      setEnquiries((enq.enquiries || []).map(mapEnquiry));
      setTimetables((tt.timetables || []).map(mapTimetable));
      setAttendanceRecords((att.records || []).map(mapAttendanceRecord));
      setExamMarks((marks.examMarks || []).map(mapExamMark));
      setLeaveApplications((leaves.leaves || []).map(mapLeave));
      setFeeStructures((fs.feeStructures || []).map(mapFeeStructure));

      // Load classes from DB
      if ((classesRes.classes || []).length > 0) {
        setClassList(classesRes.classes.map((c: any) => ({
          id: c.id, name: c.name,
          sections: Array.isArray(c.sections) ? c.sections : [],
        })));
      }
      // Load exam types from DB
      if ((examTypesRes.examTypes || []).length > 0) setExamTypesList(examTypesRes.examTypes);

      // Load schools
      if ((schoolsRes.schools || []).length > 0) {
        setSchools(schoolsRes.schools.map((s: any) => s.name));
        setSchoolList(schoolsRes.schools.map((s: any) => ({ id: s.id, name: s.name, schoolType: s.school_type })));
      }
      if ((leaveTypesRes.leaveTypes || []).length > 0)   setLeaveTypes(leaveTypesRes.leaveTypes);
      if ((eventTypesRes.eventTypes || []).length > 0)   setEventTypes(eventTypesRes.eventTypes);
      if ((expCatsRes.expenditureCategories || []).length > 0) setExpenditureCategories(expCatsRes.expenditureCategories);
      if ((payModesRes.paymentModes || []).length > 0) {
        const modes: { name: string; for_fee: boolean; for_expense: boolean }[] = payModesRes.paymentModes;
        setFeePaymentModes(modes.filter(m => m.for_fee).map(m => m.name));
        setExpensePaymentModes(modes.filter(m => m.for_expense).map(m => m.name));
      }
      if (settingsRes.settings?.academic_year) setAcademicYear(settingsRes.settings.academic_year);
      if (settingsRes.settings?.institution_name) setInstitutionName(settingsRes.settings.institution_name);
      if (settingsRes.settings?.transport_rate_per_km) setTransportRatePerKm(Number(settingsRes.settings.transport_rate_per_km) || 0);
      if ((upiRes.upiAccounts || []).length > 0) {
        setUpiAccounts(upiRes.upiAccounts.map((a: any) => ({ id: a.id, label: a.label, schoolName: a.school_name })));
      }
      if ((staffRolesRes.staffRoles || []).length > 0) setStaffRoles(staffRolesRes.staffRoles);

      // Load subjects from DB; fall back to hardcoded defaults if DB is empty
      const dbSubjects: { class_id: string; subject_name: string; max_marks: number; is_grade_subject: boolean; is_default: boolean; has_oral?: boolean }[] =
        subjectsRes.subjects || [];
      if (dbSubjects.length > 0) {
        const byClass: Record<string, string[]> = {};
        const gradeByClass: Record<string, string[]> = {};
        const maxMarksByClass: Record<string, Record<string, number>> = {};
        const masterMap = new Map<string, MasterSubjectType>();
        // "Default" is a persistent DB flag (survives renaming a default subject),
        // not a name match against a hardcoded list — a subject counts as default
        // here if ANY class's row for that name is flagged default.
        const defaultNames = new Set<string>();
        const oralNames = new Set<string>();
        for (const row of dbSubjects) {
          if (row.has_oral && !row.is_grade_subject) oralNames.add(row.subject_name);
          const cls = row.class_id;
          if (!byClass[cls]) byClass[cls] = [];
          byClass[cls].push(row.subject_name);
          if (row.is_grade_subject) {
            if (!gradeByClass[cls]) gradeByClass[cls] = [];
            gradeByClass[cls].push(row.subject_name);
          }
          if (row.max_marks !== 100) {
            if (!maxMarksByClass[cls]) maxMarksByClass[cls] = {};
            maxMarksByClass[cls][row.subject_name] = row.max_marks;
          }
          if (row.is_default) defaultNames.add(row.subject_name);
          // De-dupe across classes into the global master list (used by Teacher/Staff
          // forms) — a subject counts as "grade" here if it's graded in any class.
          if (!masterMap.has(row.subject_name) || row.is_grade_subject) {
            masterMap.set(row.subject_name, row.is_grade_subject ? "grade" : (masterMap.get(row.subject_name) || "marks"));
          }
        }
        setSubjectsByClass(byClass);
        setGradeSubjectsByClass(gradeByClass);
        setSubjectMaxMarksByClass(maxMarksByClass);
        setOralSubjects(Array.from(oralNames));
        setMasterSubjects(Array.from(masterMap, ([name, type]) => ({ name, type, isDefault: defaultNames.has(name), hasOral: oralNames.has(name) })).sort((a, b) => a.name.localeCompare(b.name)));
      }

      if (stats.error) setError(`DB: ${stats.error}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Keep data fresh across sessions without a manual page refresh: if one user
  // edits something, other open tabs/users pick it up via this background poll,
  // or immediately whenever they switch back to the tab. Silent — never shows
  // the "Connecting to database…" banner.
  useEffect(() => {
    let inFlight = false;
    const refresh = () => {
      if (inFlight) return;
      inFlight = true;
      loadAll(true).finally(() => { inFlight = false; });
    };
    const interval = setInterval(refresh, 60000);
    const onFocus = () => refresh();
    const onVisibility = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadAll]);

  // ── Student CRUD ──
  // Rethrows on failure (unlike addTeacher/addStaff) so the Add Student modal's own
  // try/catch keeps the modal open and shows the reason inline (e.g. duplicate
  // Admission Number) instead of closing as if the student had been created.
  const addStudent = useCallback(async (s: any): Promise<{ id: number; studentId: string }> => {
    try {
      const created = await apiPost("/api/super-admin/students", s);
      const res = await fetchJSON("/api/super-admin/dashboard-stats");
      setStudents((res.students || []).map(mapStudent));
      return { id: created.id, studentId: created.studentId };
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  const updateStudent = useCallback(async (id: number, data: Partial<Student>, changes?: string) => {
    const existing = studentsRef.current.find(st => st.id === id);
    const merged = { ...existing, ...data, fees: { ...(existing?.fees || {}), ...(data.fees || {}) } } as any;
    setStudents(prev => prev.map(st => st.id === id ? {
      ...st, ...data,
      fees: { ...st.fees, ...(data.fees || {}) },
      editHistory: changes ? [...(st.editHistory||[]), { timestamp: new Date().toISOString(), editedBy: actorName, changes }] : (st.editHistory||[]),
    } : st));
    try {
      await apiPut(`/api/super-admin/students/${id}`, {
        ...merged, ...merged.fees,
        customFees: data.customFees !== undefined ? data.customFees : existing?.customFees,
        feeEdits: data.feeEdits !== undefined ? data.feeEdits : existing?.feeEdits,
        changes, editedBy: actorName,
      });
    } catch (e: any) {
      // Roll back optimistic update on failure
      if (existing) setStudents(prev => prev.map(st => st.id === id ? existing : st));
      throw e;
    }
  }, [actorName]);

  const generateParentPassword = useCallback(async (studentId: number): Promise<{ username: string; password: string }> => {
    const res = await apiPost(`/api/super-admin/students/${studentId}/password`, {});
    // only this student changes (a teacher's data feed holds no student list, so re-reading everything would blank the screen)
    setStudents(prev => prev.map(st => st.id === studentId ? { ...st, fatherHasLogin: true } : st));
    return { username: res.username, password: res.password };
  }, []);

  // Permanent delete — only valid for already-inactive students (enforced server-side).
  const deleteStudent = useCallback(async (id: number) => {
    setInactiveStudents(prev => prev.filter(s => s.id !== id));
    try { await apiDelete(`/api/super-admin/students/${id}`); }
    catch (e: any) { setSaveError(e.message, "Could not delete student"); }
  }, []);

  // Soft delete — moves a student out of every active list/dashboard while keeping
  // their fee/attendance/exam history intact in the DB for later restore.
  const deactivateStudent = useCallback(async (id: number) => {
    setStudents(prev => prev.filter(s => s.id !== id));
    try { await apiPatch(`/api/super-admin/students/${id}`, { isActive: false, editedBy: actorName }); }
    catch (e: any) { setSaveError(e.message); await loadAll(); }
  }, [actorName]);

  const activateStudent = useCallback(async (id: number) => {
    setInactiveStudents(prev => prev.filter(s => s.id !== id));
    try {
      await apiPatch(`/api/super-admin/students/${id}`, { isActive: true, editedBy: actorName });
      const res = await fetchJSON("/api/super-admin/dashboard-stats");
      setStudents((res.students || []).map(mapStudent));
    } catch (e: any) { setSaveError(e.message); }
  }, [actorName]);

  const loadInactiveStudents = useCallback(async () => {
    try {
      const res = await fetchJSON("/api/super-admin/students?status=inactive");
      setInactiveStudents((res.students || []).map(mapStudent));
    } catch (e: any) { setSaveError(e.message); }
  }, []);

  const uploadDocument = useCallback((studentId: number, field: string, fileName: string) => {
    const now = schoolDate();
    setStudents(prev => prev.map(s => {
      if (s.id !== studentId) return s;
      const docs = { ...s.documents, [field]: true, [`${field}File`]: fileName };
      if (field === "aadharCard") (docs as any).aadharUploadDate = now;
      if (field === "oldTC") (docs as any).tcUploadDate = now;
      if (field === "drudikarana") (docs as any).drudikaranaUploadDate = now;
      return { ...s, documents: docs };
    }));
  }, []);

  // ── Teacher CRUD ──
  const addTeacher = useCallback(async (t: any): Promise<{ id: number; teacherId: string } | undefined> => {
    try {
      const created = await apiPost("/api/super-admin/teachers", t);
      const res = await fetchJSON("/api/super-admin/teachers");
      setTeachers((res.teachers || []).map(mapTeacher));
      return { id: created.id, teacherId: created.teacherId };
    } catch (e: any) { setSaveError(e.message); return undefined; }
  }, []);

  const updateTeacher = useCallback(async (id: number, data: Partial<Teacher>, changes?: string) => {
    setTeachers(prev => prev.map(t => t.id === id ? { ...t, ...data, editHistory: changes ? [...t.editHistory, { timestamp: new Date().toISOString(), editedBy: actorName, changes }] : t.editHistory } : t));
    try { await apiPut(`/api/super-admin/teachers/${id}`, { ...data, changes, editedBy: actorName }); }
    catch (e: any) { setSaveError(e.message); }
  }, [actorName]);

  const deleteTeacher = useCallback(async (id: number) => {
    setTeachers(prev => prev.filter(t => t.id !== id));
    try { await apiDelete(`/api/super-admin/teachers/${id}`); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  const generateTeacherPassword = useCallback(async (id: number): Promise<{ username: string; password: string } | undefined> => {
    try {
      const res = await apiPost(`/api/super-admin/teachers/${id}/password`, {});
      const teachersRes = await fetchJSON("/api/super-admin/teachers");
      setTeachers((teachersRes.teachers || []).map(mapTeacher));
      return { username: res.username, password: res.password };
    } catch (e: any) { setSaveError(e.message); return undefined; }
  }, []);

  // ── Staff CRUD ──
  const addStaff = useCallback(async (s: any): Promise<{ id: number; staffId: string } | undefined> => {
    try {
      const created = await apiPost("/api/super-admin/staff", s);
      const res = await fetchJSON("/api/super-admin/staff");
      setStaffs((res.staffs || []).map(mapStaff));
      return { id: created.id, staffId: created.staffId };
    } catch (e: any) { setSaveError(e.message); return undefined; }
  }, []);

  const updateStaff = useCallback(async (id: number, data: Partial<Staff>, changes?: string) => {
    setStaffs(prev => prev.map(s => s.id === id ? { ...s, ...data } : s));
    try { await apiPut(`/api/super-admin/staff/${id}`, { ...data, changes, editedBy: actorName }); }
    catch (e: any) { setSaveError(e.message); }
  }, [actorName]);

  const deleteStaff = useCallback(async (id: number) => {
    let deletedName: string | undefined;
    setStaffs(prev => {
      deletedName = prev.find(s => s.id === id)?.name;
      return prev.filter(s => s.id !== id);
    });
    // Routes reference a driver by name (no foreign key) — clear it locally too so the
    // Transport > Route grid doesn't keep showing a driver that no longer exists.
    if (deletedName) {
      setRoutes(prev => prev.map(r => r.driverName === deletedName ? { ...r, driverName: "", driverPhone: "" } : r));
    }
    try { await apiDelete(`/api/super-admin/staff/${id}`); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  const generateStaffPassword = useCallback(async (id: number): Promise<{ username: string; password: string } | undefined> => {
    try {
      const res = await apiPost(`/api/super-admin/staff/${id}/password`, {});
      const staffsRes = await fetchJSON("/api/super-admin/staff");
      setStaffs((staffsRes.staffs || []).map(mapStaff));
      return { username: res.username, password: res.password };
    } catch (e: any) { setSaveError(e.message); return undefined; }
  }, []);

  // ── Route CRUD ──
  const addRoute = useCallback(async (r: any) => {
    try {
      await apiPost("/api/super-admin/routes", r);
      const res = await fetchJSON("/api/super-admin/routes");
      // Re-derive areas from the current villages list — the routes GET
      // response no longer carries meaningful `areas` itself.
      setRoutes((res.routes || []).map(mapRoute).map((route: Route) => ({
        ...route,
        areas: villagesRef.current.filter(v => v.routeIds.includes(route.id)).map(v => ({ name: v.name, distanceKm: v.distanceKm })),
      })));
    } catch (e: any) { setSaveError(e.message); }
  }, []);

  const updateRoute = useCallback(async (id: number, data: Partial<Route>, changes?: string) => {
    setRoutes(prev => prev.map(r => r.id === id ? { ...r, ...data, editHistory: changes ? [...r.editHistory, { timestamp: new Date().toISOString(), editedBy: actorName, changes }] : r.editHistory } : r));
    try { await apiPut(`/api/super-admin/routes/${id}`, { ...data, changes, editedBy: actorName }); }
    catch (e: any) { setSaveError(e.message); }
  }, [actorName]);

  const deleteRoute = useCallback(async (id: number) => {
    setRoutes(prev => prev.filter(r => r.id !== id));
    try { await apiDelete(`/api/super-admin/routes/${id}`); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  // ── Village CRUD ── independent master list; a village can be a stop on
  // several routes at once via addStopToRoute/removeStopFromRoute, which hit
  // the routes/[id]/stops join-table endpoints rather than a field on the
  // village itself. Each mutation refetches the village list and re-derives
  // every route's `areas` from it in the same step, so UI reading route.areas
  // (drop-point selects, coverage chips, the Transport Fee table) reflects the
  // change immediately instead of waiting on the next background refresh.
  // These all re-throw on failure (unlike addRoute/updateRoute/deleteRoute) so
  // the Villages tab / Route stop-editor can show a server-side
  // delete-protection error inline instead of only a global banner.
  const applyVillagesAndDeriveAreas = (freshVillages: Village[]) => {
    setVillages(freshVillages);
    setRoutes(prev => prev.map(r => ({
      ...r,
      areas: freshVillages.filter(v => v.routeIds.includes(r.id)).map(v => ({ name: v.name, distanceKm: v.distanceKm })),
    })));
  };

  const refetchVillages = async () => {
    const res = await fetchJSON("/api/super-admin/villages");
    applyVillagesAndDeriveAreas((res.villages || []).map(mapVillage));
  };

  const addVillage = useCallback(async (name: string, distanceKm: number) => {
    try {
      await apiPost("/api/super-admin/villages", { name, distanceKm, createdBy: actorName });
      await refetchVillages();
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, [actorName]);

  const updateVillage = useCallback(async (id: number, data: Partial<Pick<Village, "name"|"distanceKm">>) => {
    try {
      await apiPut(`/api/super-admin/villages/${id}`, data);
      await refetchVillages();
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  const deleteVillage = useCallback(async (id: number) => {
    try {
      await apiDelete(`/api/super-admin/villages/${id}`);
      await refetchVillages();
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  const refetchExamTypes = async () => {
    const res = await fetchJSON("/api/super-admin/exam-types");
    setExamTypesList(res.examTypes || []);
  };

  const addExam = useCallback(async (name: string) => {
    try {
      await apiPost("/api/super-admin/exam-types", { name });
      await refetchExamTypes();
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  const renameExam = useCallback(async (oldName: string, newName: string) => {
    try {
      await apiPut("/api/super-admin/exam-types", { oldName, newName });
      await refetchExamTypes();
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  const deleteExam = useCallback(async (name: string) => {
    try {
      await apiDelete("/api/super-admin/exam-types", { name });
      await refetchExamTypes();
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  // Navodaya academics follow the Navodaya class; its first configured section
  // (falls back to "A") is where flagged students' marks/attendance are scoped.
  const navodayaSection = useMemo(
    () => classList.find(c => c.id === NAVODAYA_CLASS_ID)?.sections?.[0] ?? "A",
    [classList]
  );
  const academicScopeOf = useCallback(
    (student: Pick<Student, "class"|"section"|"hasNavodaya">) => resolveAcademicScope(student, navodayaSection),
    [navodayaSection]
  );

  const resetStudentAcademics = useCallback(async (studentId: number) => {
    try {
      await apiPost(`/api/super-admin/students/${studentId}/reset-academics`, {});
      const marks = await fetchJSON("/api/super-admin/exam-marks");
      setExamMarks((marks.examMarks || []).map(mapExamMark));
      const att = await fetchJSON("/api/super-admin/attendance");
      setAttendanceRecords((att.records || []).map(mapAttendanceRecord));
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  const addStopToRoute = useCallback(async (routeId: number, villageId: number) => {
    try {
      const res = await apiPost(`/api/super-admin/routes/${routeId}/stops`, { villageId });
      await refetchVillages();
      // A village moving to another route takes its students with it: reload them so their route shows the new bus.
      if (res?.movedStudents) {
        const fresh = await fetchJSON("/api/super-admin/dashboard-stats");
        setStudents((fresh.students || []).map(mapStudent));
      }
      return Number(res?.movedStudents) || 0;
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  const removeStopFromRoute = useCallback(async (routeId: number, villageId: number) => {
    try {
      await apiDelete(`/api/super-admin/routes/${routeId}/stops/${villageId}`);
      await refetchVillages();
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  // ── Fee Collection ──
  const addFeeCollection = useCallback(async (fc: Omit<FeeCollection, "id">) => {
    const result = await apiPost("/api/super-admin/fee-collections", fc);
    const newRecord: FeeCollection = { ...fc, id: Number(result.id), date: String(fc.date || "").split("T")[0] };
    setFeeCollections(prev => [newRecord, ...prev]);
    setStudents(prev => prev.map(s =>
      s.id === fc.studentId ? { ...s, feesPaid: (s.feesPaid || 0) + fc.amount } : s
    ));
  }, []);

  // ── Expenditures ──
  const addExpenditure = useCallback(async (e: Omit<ExpenditureRecord, "id"|"editHistory">) => {
    // Negative so it can never collide with (and is trivially distinguishable from) a real
    // Postgres serial id — see PENDING_SAVE_MESSAGE for why this matters.
    const tempId = -Date.now();
    setExpenditureRecords(prev => [{ ...e, id: tempId, editHistory: [] } as ExpenditureRecord, ...prev]);
    try {
      const res = await apiPost("/api/super-admin/expenditures", e);
      setExpenditureRecords(prev => prev.map(r => r.id === tempId ? { ...r, id: res.id } : r));
    } catch (ex: any) { setSaveError(ex.message); }
  }, []);

  const updateExpenditure = useCallback(async (id: number, data: Partial<ExpenditureRecord>, changes?: string) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    setExpenditureRecords(prev => prev.map(e => e.id === id ? {
      ...e, ...data,
      editHistory: changes ? [...(e.editHistory||[]), { timestamp: new Date().toISOString(), editedBy: actorName, changes }] : (e.editHistory||[]),
    } : e));
    try { await apiPut(`/api/super-admin/expenditures/${id}`, { ...data, changes, editedBy: actorName }); }
    catch (e: any) { setSaveError(e.message); }
  }, [actorName]);

  // ── Events ──
  const addEvent = useCallback(async (ev: any) => {
    const tempId = -Date.now();
    setEvents(prev => [{ ...ev, id: tempId, createdAt: new Date().toISOString() }, ...prev]);
    try {
      const res = await apiPost("/api/super-admin/events", ev);
      setEvents(prev => prev.map(e => e.id === tempId ? { ...e, id: res.id } : e));
    } catch (ex: any) { setSaveError(ex.message); }
  }, []);

  const updateEvent = useCallback(async (id: number, data: Partial<SchoolEvent>) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    setEvents(prev => prev.map(e => e.id === id ? { ...e, ...data } : e));
    try { await apiPut(`/api/super-admin/events/${id}`, data); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  const deleteEvent = useCallback(async (id: number) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    setEvents(prev => prev.filter(e => e.id !== id));
    try { await apiDelete(`/api/super-admin/events/${id}`); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  // ── Admission Enquiries ──
  const updateEnquiryStatus = useCallback(async (id: number, status: string) => {
    setEnquiries(prev => prev.map(e => e.id === id ? { ...e, status } : e));
    try { await apiPut(`/api/super-admin/enquiries/${id}`, { status }); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  const deleteEnquiry = useCallback(async (id: number) => {
    setEnquiries(prev => prev.filter(e => e.id !== id));
    try { await apiDelete(`/api/super-admin/enquiries/${id}`); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  // ── Timetables ──
  const addTimetable = useCallback(async (t: any) => {
    const tempId = -Date.now();
    setTimetables(prev => [{ ...t, id: tempId, createdAt: new Date().toISOString() }, ...prev]);
    try {
      const res = await apiPost("/api/super-admin/exam-timetables", t);
      setTimetables(prev => prev.map(tt => tt.id === tempId ? { ...tt, id: res.id } : tt));
    } catch (ex: any) { setSaveError(ex.message); }
  }, []);

  const updateTimetable = useCallback(async (id: number, data: Partial<ExamTimetable>) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    setTimetables(prev => prev.map(t => t.id === id ? { ...t, ...data } : t));
    try { await apiPut(`/api/super-admin/exam-timetables/${id}`, data); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  const deleteTimetable = useCallback(async (id: number) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    setTimetables(prev => prev.filter(t => t.id !== id));
    try { await apiDelete(`/api/super-admin/exam-timetables/${id}`); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  // ── Attendance ──
  const saveAttendance = useCallback(async (classId: string, section: string, date: string, entries: { studentId: number; status: string }[], teacherId?: number) => {
    const result = await apiPost("/api/super-admin/attendance", { classId, section, date, markedBy: actorName, entries, teacherId });
    const newRecord: AttendanceRecord = {
      id: result.id,
      date,
      classId,
      section,
      markedBy: actorName,
      markedAt: schoolDate(),
      entries: entries.map((e, i) => ({ id: i, studentId: Number(e.studentId), status: e.status })),
    };
    setAttendanceRecords(prev => [
      ...prev.filter(r => !(r.date === date && r.classId === classId && r.section === section)),
      newRecord,
    ]);
  }, [actorName]);

  // ── Subjects (synced to DB) ──
  const addSubject = useCallback((classNum: string, subject: string) => {
    setSubjectsByClass(prev => {
      const cur = prev[classNum] || [];
      if (cur.includes(subject)) return prev;
      return { ...prev, [classNum]: [...cur, subject] };
    });
    apiPost("/api/super-admin/subjects", { classId: classNum, subjectName: subject, maxMarks: 100, isGradeSubject: false, hasOral: oralRef.current.includes(subject) })
      .catch((e: any) => setSaveError(e.message));
  }, []);

  const addSubjectWithConfig = useCallback((classNum: string, subject: string, maxMarks: number, isGrade: boolean) => {
    setSubjectsByClass(prev => {
      const cur = prev[classNum] || [];
      if (cur.includes(subject)) return prev;
      return { ...prev, [classNum]: [...cur, subject] };
    });
    if (maxMarks !== 100) {
      setSubjectMaxMarksByClass(prev => ({ ...prev, [classNum]: { ...(prev[classNum] || {}), [subject]: maxMarks } }));
    }
    if (isGrade) {
      setGradeSubjectsByClass(prev => {
        const cur = prev[classNum] || [];
        if (cur.includes(subject)) return prev;
        return { ...prev, [classNum]: [...cur, subject] };
      });
    }
    apiPost("/api/super-admin/subjects", { classId: classNum, subjectName: subject, maxMarks, isGradeSubject: isGrade, hasOral: !isGrade && oralRef.current.includes(subject) })
      .catch((e: any) => setSaveError(e.message));
  }, []);

  const removeSubject = useCallback((classNum: string, subject: string) => {
    setSubjectsByClass(prev => {
      const cur = prev[classNum] || [];
      return { ...prev, [classNum]: cur.filter(s => s !== subject) };
    });
    setGradeSubjectsByClass(prev => ({ ...prev, [classNum]: (prev[classNum] || []).filter(s => s !== subject) }));
    setSubjectMaxMarksByClass(prev => { const n = { ...(prev[classNum] || {}) }; delete n[subject]; return { ...prev, [classNum]: n }; });
    fetch("/api/super-admin/subjects", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId: classNum, subjectName: subject }),
    }).catch((e: any) => setSaveError(e.message));
  }, []);

  const setSubjectMaxMark = useCallback((classNum: string, subject: string, maxMarks: number) => {
    setSubjectMaxMarksByClass(prev => ({ ...prev, [classNum]: { ...(prev[classNum] || {}), [subject]: maxMarks } }));
    fetch("/api/super-admin/subjects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId: classNum, subjectName: subject, maxMarks }),
    }).catch((e: any) => setSaveError(e.message));
  }, []);

  const toggleGradeSubject = useCallback((classNum: string, subject: string, isGrade: boolean) => {
    setGradeSubjectsByClass(prev => {
      const cur = prev[classNum] || [];
      if (isGrade) return cur.includes(subject) ? prev : { ...prev, [classNum]: [...cur, subject] };
      return { ...prev, [classNum]: cur.filter(s => s !== subject) };
    });
    fetch("/api/super-admin/subjects", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId: classNum, subjectName: subject, isGradeSubject: isGrade }),
    }).catch((e: any) => setSaveError(e.message));
  }, []);

  const updateTransportRatePerKm = useCallback(async (rate: number) => {
    await apiPost("/api/super-admin/system-settings", { key: "transport_rate_per_km", value: String(rate) });
    setTransportRatePerKm(rate);
  }, []);

  const refreshClassList = useCallback(async () => {
    const res = await fetchJSON("/api/super-admin/classes").catch(() => ({ classes: [] }));
    setClassList((res.classes || []).map((c: any) => ({
      id: c.id, name: c.name,
      sections: Array.isArray(c.sections) ? c.sections : [],
    })));
  }, []);

  const addClass = useCallback(async (name: string, sections: string[]) => {
    await apiPost("/api/super-admin/classes", { name, sections });
    await refreshClassList();
  }, [refreshClassList]);

  const updateClass = useCallback(async (id: string, name: string, sections: string[]) => {
    await apiPost("/api/super-admin/classes", { id, name, sections });
    await refreshClassList();
  }, [refreshClassList]);

  const removeClass = useCallback(async (id: string) => {
    const res = await fetch("/api/super-admin/classes", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Delete failed");
    }
    await refreshClassList();
  }, [refreshClassList]);

  const addMasterSubject = useCallback((name: string, type: MasterSubjectType, hasOral = false) => {
    const oral = type === 'marks' && hasOral;
    setMasterSubjects(prev => prev.some(s => s.name === name) ? prev : [...prev, { name, type, isDefault: false, hasOral: oral }]);
    if (oral) setOralSubjects(prev => prev.includes(name) ? prev : [...prev, name]);
  }, []);

  const removeMasterSubject = useCallback((name: string) => {
    setMasterSubjects(prev => prev.filter(s => s.name !== name));
  }, []);

  const updateMasterSubject = useCallback((oldName: string, newName: string, newType: MasterSubjectType, hasOral = false) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const oral = newType === 'marks' && hasOral;   // grade-based subjects never have oral
    setMasterSubjects(prev => prev.map(s => s.name === oldName ? { name: trimmed, type: newType, hasOral: oral } : s));
    setOralSubjects(prev => {
      const rest = prev.filter(s => s !== oldName && s !== trimmed);
      return oral ? [...rest, trimmed] : rest;
    });
    if (oldName !== trimmed) {
      setSubjectsByClass(prev => {
        const next: Record<string, string[]> = {};
        for (const cls in prev) next[cls] = prev[cls].map(s => s === oldName ? trimmed : s);
        return next;
      });
      setSubjectMaxMarksByClass(prev => {
        const next: Record<string, Record<string, number>> = {};
        for (const cls in prev) {
          next[cls] = { ...prev[cls] };
          if (next[cls][oldName] !== undefined) { next[cls][trimmed] = next[cls][oldName]; delete next[cls][oldName]; }
        }
        return next;
      });
    }
    setGradeSubjectsByClass(prev => {
      const next: Record<string, string[]> = {};
      for (const cls in prev) {
        const renamed = prev[cls].map(s => s === oldName ? trimmed : s);
        next[cls] = newType === 'marks' ? renamed.filter(s => s !== trimmed) : renamed;
      }
      return next;
    });
    apiPut("/api/super-admin/subjects", { oldName, newName: trimmed, isGradeSubject: newType === 'grade', hasOral: oral })
      .catch((e: any) => setSaveError(e.message));
  }, []);

  const markTimetableComplete = useCallback((id: number, completed: boolean) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    setCompletedTimetableIds(prev => completed ? [...prev.filter(x => x !== id), id] : prev.filter(x => x !== id));
    setTimetables(prev => prev.map(t => t.id === id ? { ...t, isCompleted: completed } : t));
    apiPatch(`/api/super-admin/exam-timetables/${id}`, { isCompleted: completed })
      .catch((e: any) => setSaveError(e.message));
  }, []);

  // ── Exam Marks ──
  const _saveMarks = useCallback(async (data: Omit<StudentExamMark, "id"|"createdAt">, teacherId?: number) => {
    const tempId = -Date.now();
    const newMark: StudentExamMark = { ...data, id: tempId, createdAt: new Date().toISOString(), subjects: data.subjects, subjectMarks: data.subjects };
    setExamMarks(prev => {
      const exists = prev.findIndex(m => m.studentId===data.studentId && m.examType===data.examType && m.classId===data.classId && m.section===data.section && m.academicYear===data.academicYear);
      // mirror the server: only a real change (or a first save) makes the marks "unsent" again
      const sig = (subs: SubjectMark[]) => JSON.stringify([...subs].map(x => [x.subject, x.maxMarks, x.obtainedMarks, x.grade ?? null, x.maxOral ?? null, x.maxWritten ?? null, x.obtainedOral ?? null, x.obtainedWritten ?? null]).sort());
      newMark.unsent = exists >= 0 && sig(prev[exists].subjects) === sig(data.subjects) ? (prev[exists].unsent ?? 1) : 1;
      if (exists >= 0) return prev.map((m, i) => i === exists ? newMark : m);
      return [...prev, newMark];
    });
    try {
      const payload = { ...data, subjectMarks: data.subjects, createdBy: actorName, teacherId };
      const res = await apiPost("/api/super-admin/exam-marks", payload);
      setExamMarks(prev => prev.map(m => m.id === tempId ? { ...m, id: res.id } : m));
      return res.id;
    } catch (e: any) { setSaveError(e.message); return tempId; }
  }, [actorName]);

  const saveExamMarks = useCallback(async (data: Omit<StudentExamMark, "id"|"createdAt">, teacherId?: number) => {
    await _saveMarks(data, teacherId);
  }, [_saveMarks]);

  const addExamMark = useCallback(async (data: Omit<StudentExamMark, "id"|"createdAt">, teacherId?: number) => {
    await _saveMarks(data, teacherId);
  }, [_saveMarks]);

  const updateExamMark = useCallback(async (id: number, subjects: SubjectMark[]) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    const existing = examMarks.find(m => m.id === id);
    if (!existing) return;
    await _saveMarks({ ...existing, subjects });
  }, [examMarks, _saveMarks]);

  const deleteExamMark = useCallback(async (id: number) => {
    setExamMarks(prev => prev.filter(m => m.id !== id));
  }, []);

  const sendMarksToParent = useCallback(async (p: { classId: string; section: string; examType: string; academicYear: string }) => {
    try {
      const res = await apiPost("/api/super-admin/exam-marks/send", p);
      setExamMarks(prev => prev.map(m => m.classId === p.classId && m.section === p.section && m.examType === p.examType && m.academicYear === p.academicYear ? { ...m, unsent: 0 } : m));
      return Number(res.sent) || 0;
    } catch (e: any) { setSaveError(e.message); throw e; }
  }, []);

  // ── Leaves ──
  const addLeave = useCallback(async (l: Omit<LeaveApplication, "id"|"appliedAt">) => {
    const tempId = -Date.now();
    setLeaveApplications(prev => [{ ...l, id: tempId, appliedAt: new Date().toISOString() } as LeaveApplication, ...prev]);
    try {
      const res = await apiPost("/api/super-admin/leaves", l);
      setLeaveApplications(prev => prev.map(la => la.id === tempId ? { ...la, id: res.id } : la));
    } catch (e: any) { setSaveError(e.message); }
  }, []);

  const updateLeaveStatus = useCallback(async (id: number, status: string, reviewedBy: string, remarks?: string) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    setLeaveApplications(prev => prev.map(l => l.id === id ? { ...l, status, reviewedBy, reviewedAt: new Date().toISOString(), remarks } : l));
    try { await apiPut(`/api/super-admin/leaves/${id}`, { status, reviewedBy, remarks }); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  const deleteLeave = useCallback(async (id: number) => {
    if (id < 0) { setSaveError(PENDING_SAVE_MESSAGE); return; }
    setLeaveApplications(prev => prev.filter(l => l.id !== id));
    try { await apiDelete(`/api/super-admin/leaves/${id}`); }
    catch (e: any) { setSaveError(e.message); }
  }, []);

  // ── Fee Structure ──
  const saveFeeStructure = useCallback(async (fs: ClassFeeStructure, changes?: string) => {
    setFeeStructures(prev => {
      const idx = prev.findIndex(s =>
        s.class === fs.class && s.studentType === fs.studentType &&
        s.school === fs.school && (s.section ?? "") === (fs.section ?? "")
      );
      const newEntry = changes ? { timestamp: new Date().toISOString(), editedBy: actorName, changes } : null;
      const withHistory: ClassFeeStructure = newEntry
        ? { ...fs, editHistory: [...(idx >= 0 ? prev[idx].editHistory || [] : []), newEntry] }
        : fs;
      if (idx >= 0) return prev.map((s, i) => i === idx ? withHistory : s);
      return [...prev, withHistory];
    });
    try { await apiPost("/api/super-admin/fee-structure", { ...fs, lastUpdatedBy: actorName }); }
    catch (e: any) { setSaveError(e.message); }
  }, [actorName]);

  const value: SuperAdminDataCtx = {
    currentUser: resolvedUser,
    students, inactiveStudents, assignedClasses, teachers, staffs, routes, villages, feeCollections, expenditureRecords,
    events, enquiries, timetables, attendanceRecords, examMarks, leaveApplications, feeStructures,
    classList, addClass, updateClass, removeClass,
    examTypesList, addExam, renameExam, deleteExam,
    schools, schoolList, leaveTypes, eventTypes, expenditureCategories,
    feePaymentModes, expensePaymentModes, academicYear, institutionName,
    transportRatePerKm, updateTransportRatePerKm,
    upiAccounts, staffRoles,
    subjectsByClass, gradeSubjectsByClass, subjectMaxMarksByClass, completedTimetableIds,
    loading, error, saveError, saveErrorTitle, refreshAll: loadAll, clearSaveError,
    masterSubjects, oralSubjects, addMasterSubject, removeMasterSubject, updateMasterSubject,
    addSubject, addSubjectWithConfig, removeSubject, setSubjectMaxMark, toggleGradeSubject,
    markTimetableComplete,
    addStudent, updateStudent, deleteStudent, deactivateStudent, activateStudent, loadInactiveStudents, uploadDocument, generateParentPassword,
    addTeacher, updateTeacher, deleteTeacher, generateTeacherPassword,
    addStaff, updateStaff, deleteStaff, generateStaffPassword,
    addRoute, updateRoute, deleteRoute,
    addVillage, updateVillage, deleteVillage, addStopToRoute, removeStopFromRoute,
    academicScopeOf, resetStudentAcademics,
    addFeeCollection,
    addExpenditure, updateExpenditure,
    addEvent, updateEvent, deleteEvent,
    updateEnquiryStatus, deleteEnquiry,
    addTimetable, updateTimetable, deleteTimetable,
    saveAttendance, saveExamMarks, addExamMark, updateExamMark, deleteExamMark, sendMarksToParent,
    addLeave, updateLeaveStatus, deleteLeave,
    saveFeeStructure,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
