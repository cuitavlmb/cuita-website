// The details of a teacher's service / experience letter that the teacher record does not hold (end date, designation, he / she,
// who signs). They are asked, prefilled, when the letter is printed and travel with the request: the browser passes them straight
// to the drawing code, the app sends them as `?extra=<json>`. Everything that arrives from outside goes through sanitizeLetterExtras.

export type Pronoun = "he" | "she" | "they";
export interface LetterExtras {
  startDate: string;      // YYYY-MM-DD; defaults to the teacher's joining date
  endDate: string;        // YYYY-MM-DD; empty = still working ("till date")
  designation: string;    // optional job title, e.g. "Senior Teacher"
  pronoun: Pronoun;       // how the letter refers to the teacher (they / their by default)
  includeClasses: boolean;
  signatoryName: string;
  signatoryTitle: string;
  issueDate: string;      // YYYY-MM-DD
}

export const MAX_LETTER_JSON = 3000;
const text = (v: unknown, max: number) => (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, max);
const isoDate = (v: unknown) => { const t = text(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : ""; };

export function sanitizeLetterExtras(raw: unknown): LetterExtras {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pronoun = o.pronoun === "he" || o.pronoun === "she" ? o.pronoun : "they";
  return {
    startDate: isoDate(o.startDate), endDate: isoDate(o.endDate), designation: text(o.designation, 60), pronoun,
    includeClasses: o.includeClasses !== false, signatoryName: text(o.signatoryName, 80), signatoryTitle: text(o.signatoryTitle, 60), issueDate: isoDate(o.issueDate),
  };
}

/** The `extra` query value. null when absent; throws an Error with a clear message when it is not usable. */
export function parseLetterExtra(value: string | null): LetterExtras | null {
  if (value === null || value === "") return null;
  if (value.length > MAX_LETTER_JSON) throw new Error("The letter details are too long.");
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error("The letter details are not valid."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("The letter details are not valid.");
  return sanitizeLetterExtras(parsed);
}

/** Defaults: start = joining date, still working, they / their, signed by the Headmaster/Secretary, dated today. */
export function defaultLetterExtras(teacher: { joiningDate?: string }, signatoryName: string, today: Date): LetterExtras {
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return {
    startDate: (teacher.joiningDate ?? "").split("T")[0], endDate: "", designation: "", pronoun: "they", includeClasses: true,
    signatoryName: signatoryName.trim(), signatoryTitle: "Headmaster/Secretary", issueDate: iso,
  };
}
