// The details the two government study certificates need that the student record does not hold (classes studied from/to,
// year passed, leaving date ...) plus the school's own address and the student's Kannada name and address. They are typed
// (prefilled) when a certificate is printed, so they travel with the request: the browser passes them straight to the drawing
// code, the app sends them as `?extra=<json>`. Everything that arrives from outside goes through sanitizeExtras: unknown keys
// are dropped, text is trimmed and capped. All text printed on these certificates is Kannada.
import { classKn, transliterate } from "@/lib/kannadaTransliterate";

export interface CertSchool { name: string; village: string; taluk: string; district: string; headmaster: string }
export interface CertKn { name: string; father: string; village: string; taluk: string; district: string }
export interface CertClassRow { cls: string; from: string; to: string; ref: string }
export interface CertExamRow { cls: string; year: string; result: string; ref: string }
export interface CertExtras {
  classFrom: string; classTo: string; yearPassed: string; leavingDate: string; place: string; issueDate: string;
  school: CertSchool; kn: CertKn; rows: CertClassRow[]; exams: CertExamRow[];
}

/** Used when the school has not saved its own details in Settings: the place, taluk and district printed on the school's own scan. */
export const SCHOOL_DEFAULTS: CertSchool = {
  name: "ಕ್ಯುಟಾ ಶಾಲೆ", village: "ಊರು", taluk: "ತಾಲೂಕು", district: "ಜಿಲ್ಲೆ", headmaster: "",
};
export const MAX_ROWS = 4;
export const MAX_EXTRA_JSON = 8000;

const text = (v: unknown, max = 60) => (typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/\s+/g, " ").trim().slice(0, max);

/** "2018-06-09" -> "09-06-2018"; anything else is returned as typed. */
export function dmy(v: string | undefined): string {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec((v ?? "").trim());
  return m ? `${m[3].padStart(2, "0")}-${m[2].padStart(2, "0")}-${m[1]}` : (v ?? "").trim();
}

export function sanitizeExtras(raw: unknown): CertExtras {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const sc = (o.school && typeof o.school === "object" ? o.school : {}) as Record<string, unknown>;
  const kn = (o.kn && typeof o.kn === "object" ? o.kn : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, MAX_ROWS) : []);
  return {
    classFrom: text(o.classFrom, 30), classTo: text(o.classTo, 30), yearPassed: text(o.yearPassed, 20),
    leavingDate: text(o.leavingDate, 20), place: text(o.place, 60), issueDate: text(o.issueDate, 20),
    school: { name: text(sc.name, 100), village: text(sc.village), taluk: text(sc.taluk), district: text(sc.district), headmaster: text(sc.headmaster, 80) },
    kn: { name: text(kn.name, 80), father: text(kn.father, 80), village: text(kn.village), taluk: text(kn.taluk), district: text(kn.district) },
    rows: list(o.rows).map((r: any) => ({ cls: text(r?.cls, 40), from: text(r?.from, 20), to: text(r?.to, 20), ref: text(r?.ref, 30) })),
    exams: list(o.exams).map((r: any) => ({ cls: text(r?.cls, 40), year: text(r?.year, 20), result: text(r?.result, 20), ref: text(r?.ref, 30) })),
  };
}

/** The `extra` query value of the PDF routes. null when absent; throws an Error with a clear message when it is not usable. */
export function parseExtraParam(value: string | null): CertExtras | null {
  if (value === null || value === "") return null;
  if (value.length > MAX_EXTRA_JSON) throw new Error("The extra details are too long.");
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error("The extra details are not valid."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("The extra details are not valid.");
  return sanitizeExtras(parsed);
}

interface StudentKnSource {
  name?: string; fatherName?: string; village?: string; taluk?: string; city?: string;
  nameKn?: string; fatherNameKn?: string; villageKn?: string; talukKn?: string; districtKn?: string;
}
/** The student's Kannada text: what was saved on the student, else the automatic suggestion from the English record. */
export function studentKn(s: StudentKnSource): CertKn {
  const pick = (saved: string | undefined, english: string | undefined) => (saved ?? "").trim() || transliterate(english);
  return {
    name: pick(s.nameKn, s.name), father: pick(s.fatherNameKn, s.fatherName),
    village: pick(s.villageKn, s.village), taluk: pick(s.talukKn, s.taluk), district: pick(s.districtKn, s.city),
  };
}

/** What is printed when nothing was typed: current class as the last class, the academic year as the year passed, today as the date. */
export function defaultExtras(
  s: StudentKnSource & { class?: string; dateOfAdmission?: string; admissionNumber?: string },
  className: string, academicYear: string, school: Partial<CertSchool>, today: Date,
): CertExtras {
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const admitted = (s.dateOfAdmission ?? "").split("T")[0];
  const merged: CertSchool = {
    name: school.name || SCHOOL_DEFAULTS.name, village: school.village || SCHOOL_DEFAULTS.village, taluk: school.taluk || SCHOOL_DEFAULTS.taluk,
    district: school.district || SCHOOL_DEFAULTS.district, headmaster: school.headmaster || SCHOOL_DEFAULTS.headmaster,
  };
  const cls = classKn(className);
  const ref = (s.admissionNumber ?? "").trim();
  return {
    classFrom: "", classTo: cls, yearPassed: academicYear, leavingDate: "", place: merged.village, issueDate: iso,
    school: merged, kn: studentKn(s),
    rows: [{ cls, from: admitted, to: "", ref }],
    exams: [{ cls, year: academicYear, result: "", ref }],
  };
}

/** Reads the school keys (Kannada text) out of the system settings object. */
export function schoolFromSettings(settings: Record<string, string> | undefined): Partial<CertSchool> {
  const g = (k: string) => (settings?.[k] ?? "").trim();
  return { name: g("school_name_kn"), village: g("school_village_kn"), taluk: g("school_taluk_kn"), district: g("school_district_kn"), headmaster: g("headmaster_name_kn") };
}
/** The Settings keys, in the order of CertSchool. */
export const SCHOOL_SETTING_KEYS: Record<keyof CertSchool, string> = {
  name: "school_name_kn", village: "school_village_kn", taluk: "school_taluk_kn", district: "school_district_kn", headmaster: "headmaster_name_kn",
};

// Only words that apply to a student: son / daughter (no husband, wife ...), chosen from the gender on the record.
/** "ಮಗ" (son) or "ಮಗಳು" (daughter); both when the gender is not recorded. */
export function relationWord(gender: string | undefined): string {
  const g = (gender ?? "").toLowerCase();
  return g === "male" ? "ಮಗ" : g === "female" ? "ಮಗಳು" : "ಮಗ/ಮಗಳು";
}
/** "ಕುಮಾರ" (boy) or "ಕುಮಾರಿ" (girl). */
export function salutation(gender: string | undefined): string {
  const g = (gender ?? "").toLowerCase();
  return g === "male" ? "ಕುಮಾರ" : g === "female" ? "ಕುಮಾರಿ" : "ಕುಮಾರ/ಕುಮಾರಿ";
}
/** "ರವರ ಮಗನಾಗಿದ್ದು," / "ರವರ ಮಗಳಾಗಿದ್ದು," (the Annexure-C wording). */
export function relationVerb(gender: string | undefined): string {
  const g = (gender ?? "").toLowerCase();
  return g === "male" ? "ರವರ ಮಗನಾಗಿದ್ದು," : g === "female" ? "ರವರ ಮಗಳಾಗಿದ್ದು," : "ರವರ ಮಗ/ಮಗಳಾಗಿದ್ದು,";
}
