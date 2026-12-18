// ONE place for the values that used to be typed into many files. Edit here and the whole app (screens, PDFs, the phone app)
// follows. Things that change while the school runs (academic year, the Kannada certificate names) stay in Settings; the
// values below are the defaults used when Settings has nothing yet.

// ── The school ───────────────────────────────────────────────────────────────────────────────────────────────────────
export const SCHOOL = {
  name: "CUITA School",
  shortName: "CUITA School",
  letterheadName: "CUITA SCHOOL",        // printed in capitals on receipts, hall tickets, report cards
  orgLine: "PRE-PRIMARY / LOWER PRIMARY SCHOOL",
  tagline: "Education is Key to Progress",
  trustName: "CUITA EDUCATIONAL TRUST",
  affiliation: "Recognised by Govt. of Karnataka",
  medium: "English",
  place: "Town",
  taluk: "Taluk",
  district: "District",
  state: "Karnataka",
  pincode: "000000",
  address: "Address to be updated",
  shortAddress: "Address to be updated",
  phones: ["9110258028"],
  email: "cuita.vlmb@gmail.com",
  logoPath: "/images/school-logo.png",
  buildingPath: "/images/school-building.jpg",
  emblemPath: "/images/karnataka-emblem.png",
  themeColor: "#0f1e3d",
  signatory: { headmaster: "Headmaster", secretary: "Secretary", both: "Headmaster/Secretary" },
  upiAccounts: [
    { label: "CUITA School UPI (to be updated)", schoolName: "CUITA School" },
    { label: "Group UPI (to be updated)", schoolName: "All" },
  ],
} as const;

// Who built the system (the website footer "Designed & built by"; the app shows the same company)
export const BUILT_BY = {
  company: "CUITA TECH SOLUTIONS",
  logo: "/images/team/cuita-logo.jpg",
  phone: "+91-9110258028",
  email: "cuita.vlmb@gmail.com",
  website: { label: "CUITA Tech Solutions", url: "https://CUITATechSolutions.com" },
} as const;

export const SCHOOL_PHONE_LINE = `MOB : ${SCHOOL.phones.join(", ")}`;
export const SCHOOL_PHONE_PHO = `Pho: ${SCHOOL.phones[0]}`;

// ── Academic year ───────────────────────────────────────────────────────────────────────────────────────────────────
export const ACADEMIC_YEAR = { startMonth: 4 /* April */ } as const;

/** "2026-27" for a date in or after April 2026 (the month the year starts is ACADEMIC_YEAR.startMonth). */
export function academicYearLabel(d: Date = new Date()): string {
  const y = d.getMonth() + 1 >= ACADEMIC_YEAR.startMonth ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}
/** First day (YYYY-MM-DD) of the academic year that contains [d]. */
export function academicYearStart(d: Date = new Date()): string {
  const y = d.getMonth() + 1 >= ACADEMIC_YEAR.startMonth ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String(ACADEMIC_YEAR.startMonth).padStart(2, "0")}-01`;
}
/** "Apr–Mar 2026-27" style label of the current school year (used under the Year totals). */
export function academicYearRangeLabel(d: Date = new Date()): string {
  const m = MONTHS_SHORT;
  return `${m[ACADEMIC_YEAR.startMonth - 1]}–${m[(ACADEMIC_YEAR.startMonth + 10) % 12]} ${academicYearLabel(d)}`;
}
export const copyrightYear = (d: Date = new Date()) => d.getFullYear();

// ── Time zone: every "today" and "now" the server stores is school time (India), not UTC or the server's clock ────────
export const TIME = { zone: "Asia/Kolkata", offsetMinutes: 330 } as const;
function schoolParts(d: Date) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TIME.zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
  return p as Record<string, string>;
}
/** YYYY-MM-DD in school time. */
export function schoolDate(d: Date = new Date()): string { const p = schoolParts(d); return `${p.year}-${p.month}-${p.day}`; }
/** HH:MM:SS (24 h) in school time. */
export function schoolTime(d: Date = new Date()): string { const p = schoolParts(d); return `${p.hour}:${p.minute}:${p.second}`; }

// ── Grading ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// Percent at or above `min` gives the grade. This is the scale used for subject grades on the mark sheet and report card.
export const SUBJECT_GRADES = ["A+", "A", "B+", "B", "C+", "C"] as const;
export const SUBJECT_GRADE_SCALE: { min: number; grade: string }[] = [
  { min: 90, grade: "A+" }, { min: 70, grade: "A" }, { min: 50, grade: "B+" }, { min: 30, grade: "B" }, { min: 0, grade: "C" },
];
export const subjectGradeOf = (pct: number) => (SUBJECT_GRADE_SCALE.find(g => pct >= g.min) ?? SUBJECT_GRADE_SCALE[SUBJECT_GRADE_SCALE.length - 1]).grade;
// FA papers are out of 25 and graded on marks (the school's printed scale): 23-25 A+, 20-22 A, 17-19 B+, 14-16 B, 11-13 C+, 0-10 C.
export const FA_MAX_MARKS = 25;
export const TWENTY_FIVE_SCALE: { min: number; grade: string }[] = [
  { min: 23, grade: "A+" }, { min: 20, grade: "A" }, { min: 17, grade: "B+" }, { min: 14, grade: "B" }, { min: 11, grade: "C+" }, { min: 0, grade: "C" },
];
export const gradeOnTwentyFive = (marks: number) => (TWENTY_FIVE_SCALE.find(g => marks >= g.min) ?? TWENTY_FIVE_SCALE[TWENTY_FIVE_SCALE.length - 1]).grade;
/** A subject's grade from its marks: a 25-mark paper on the 25-mark scale, anything else on the percentage scale. */
export const subjectGradeForMarks = (marks: number, max: number) =>
  max === FA_MAX_MARKS ? gradeOnTwentyFive(marks) : max > 0 ? subjectGradeOf((marks / max) * 100) : "";
// The 8-step overall grade (A1 ... E) printed on student results.
export const OVERALL_GRADE_SCALE: { min: number; grade: string }[] = [
  { min: 91, grade: "A1" }, { min: 81, grade: "A2" }, { min: 71, grade: "B1" }, { min: 61, grade: "B2" },
  { min: 51, grade: "C1" }, { min: 41, grade: "C2" }, { min: 33, grade: "D" }, { min: 0, grade: "E" },
];
export const overallGradeOf = (pct: number) => (OVERALL_GRADE_SCALE.find(g => pct >= g.min) ?? OVERALL_GRADE_SCALE[OVERALL_GRADE_SCALE.length - 1]).grade;

// ── Rules ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export const SCHOOL_LIST = [SCHOOL.shortName];

// ── Photos, videos and voice notes (homework, events, gallery) ─────────────────────────────────────────────────────
const MB = 1024 * 1024;
export const MEDIA_LIMITS = {
  video: { maxBytes: 60 * MB, maxSeconds: 10 * 60 },
  audio: { maxBytes: 10 * MB, maxSeconds: 5 * 60 },
  photo: { maxBytes: 10 * MB },
  totalBytes: 3 * 1024 * MB,            // everything together
  permanentAlbumBytes: 500 * MB,        // the gallery's Permanent Album (inside the total)
  homeworkKeepDays: 7,                  // homework photo / video / voice note, counted from the homework date
  eventVideoKeepDays: 7,                // an event's video, counted from when it was marked Completed
  galleryKeepDays: 30,                  // a gallery photo / video (not in the Permanent Album), counted from the upload
} as const;

export const RULES = {
  attendanceMinPercent: 75,
  paidLeavesPerMonth: 1,
  defaultMaxMarks: 100,
  maxMarksCap: 125,
  defaultExamStart: "09:00",
  defaultExamEnd: "12:00",
  rteZeroFeeKeys: ["tuitionFee", "developmentFee", "previousYearPending"],
  navodayaClassId: "navodaya",
  navodayaEligibleClasses: ["4", "5"],
  receiptPrefix: "RCP",
  receiptStart: 1000,
  idPrefix: { student: "STU-", teacher: "TCH-", staff: "STF-" },
  passwordMinLength: { superAdmin: 8, other: 4 },   // today's rules kept: the super admin 8, everyone else 4 (change here to raise them)
  bcryptCost: 10,
  sessionHours: 8,                // website (browser) logins; the phone app stays logged in until logout / password reset
  mobileSessionDays: 3650,        // parent app: effectively until logout / password reset (see lib/mobileAuth.ts)
  transportRatePerKmSeed: "600",
} as const;

// ── Roles / lists that code depends on ──────────────────────────────────────────────────────────────────────────────
export const ROLES = { accountant: "Accountant", driver: "Driver" } as const;
export const SALARY_CATEGORY = "Staff & Salary";
export const STUDENT_TYPES = ["Regular", "New Admission"] as const;
export const GENDERS = ["Male", "Female", "Other"] as const;
export const ATTENDANCE_STATUSES = ["Present", "Absent", "Late", "Holiday", "Leave", "Half Day"] as const;
export const LEAVE_TYPE_DEFAULT = "Casual Leave";

// ── Limits (what may be typed / uploaded) ───────────────────────────────────────────────────────────────────────────
export const LIMITS = {
  phoneDigits: 10, aadhaarDigits: 12, satsDigits: 20, penDigits: 11, pincodeDigits: 6,
  nameMax: 50, studentNameMax: 72, emailMax: 50, addressMax: 250, otherDetailsMax: 500,
  moneyDigits: 12, salaryDigits: 8, reminderAmountDigits: 9,
  uploadMaxBytes: 5 * 1024 * 1024, uploadImageTypes: ["image/jpeg", "image/png"],
  dobMin: "1900-01-01",
} as const;

// ── Locale ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export const LOCALE = { tag: "en-IN", currency: "₹" } as const;
export const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const formatMoney = (n: number) => `${LOCALE.currency}${Number(n || 0).toLocaleString(LOCALE.tag)}`;

// ── Fee heads: ONE list used by fee calculation, fee structure, statements, receipts and the phone app ──────────────────
export const FEE_HEADS: { key: string; label: string }[] = [
  { key: "applicationFee", label: "Application Fee" }, { key: "admissionFee", label: "Admission Fee" },
  { key: "tuitionFee", label: "Tuition Fee" }, { key: "sportsFee", label: "Sports Fee" },
  { key: "examinationFee", label: "Examination Fee" }, { key: "uniformFee", label: "Uniform Fee" },
  { key: "culturalActivitiesFee", label: "Cultural Activities Fee" }, { key: "annualDayFee", label: "Annual Day Fee" },
  { key: "booksFee", label: "Books Fee" }, { key: "vanFee", label: "Van Fee" }, { key: "hostelFee", label: "Hostel Fee" },
  { key: "developmentFee", label: "Development Fee" }, { key: "previousYearPending", label: "Previous Year Pending" },
  { key: "other", label: "Other" },
];

// ── Classes ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export const CLASS_ORDER = ["BBS", "LKG", "UKG", "1", "2", "3", "4", "5"] as const;
export const CLASS_DISPLAY: Record<string, string> = { BBS: "Pre Nursery", LKG: "LKG", UKG: "UKG" };
export const classDisplayName = (id: string) => CLASS_DISPLAY[id] ?? `Class ${id}`;
export const SECTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
export const DEFAULT_SECTIONS = ["A", "B"] as const;

// ── The part of the config the phone app may read (GET /api/mobile/config) ──────────────────────────────────────────────
export function publicConfig() {
  return {
    school: { name: SCHOOL.name, shortName: SCHOOL.shortName, tagline: SCHOOL.tagline, place: SCHOOL.place, taluk: SCHOOL.taluk, district: SCHOOL.district, phones: SCHOOL.phones, email: SCHOOL.email },
    academicYear: { startMonth: ACADEMIC_YEAR.startMonth, current: academicYearLabel(), start: academicYearStart() },
    time: TIME,
    grading: { subject: SUBJECT_GRADE_SCALE, overall: OVERALL_GRADE_SCALE },
    rules: { attendanceMinPercent: RULES.attendanceMinPercent, defaultMaxMarks: RULES.defaultMaxMarks, maxMarksCap: RULES.maxMarksCap, passwordMinLength: RULES.passwordMinLength, rteZeroFeeKeys: RULES.rteZeroFeeKeys, navodayaEligibleClasses: RULES.navodayaEligibleClasses },
    limits: LIMITS,
    locale: LOCALE,
    feeHeads: FEE_HEADS,
    classes: { order: CLASS_ORDER, display: CLASS_DISPLAY, sectionLetters: SECTION_LETTERS, defaultSections: DEFAULT_SECTIONS },
    lists: { studentTypes: STUDENT_TYPES, genders: GENDERS, attendanceStatuses: ATTENDANCE_STATUSES },
  };
}
