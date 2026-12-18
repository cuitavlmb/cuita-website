// Which part of the day a leave request is for. A half-day leave (session 1 = morning, session 2 = afternoon) is always
// for one day and counts as half a day; a full-day leave counts every calendar day from "from" to "to".

export const LEAVE_SESSIONS = ["Full Day", "Session 1", "Session 2"] as const;
export type LeaveSession = (typeof LEAVE_SESSIONS)[number];
export const LEAVE_SESSION_DEFAULT: LeaveSession = "Full Day";

/** The choices shown in the apply forms. */
export const LEAVE_SESSION_OPTIONS: { value: LeaveSession; label: string }[] = [
  { value: "Full Day", label: "Full day leave" },
  { value: "Session 1", label: "Half day leave (Session 1)" },
  { value: "Session 2", label: "Half day leave (Session 2)" },
];

export const isLeaveSession = (s: unknown): s is LeaveSession =>
  typeof s === "string" && (LEAVE_SESSIONS as readonly string[]).includes(s);

export const isHalfDaySession = (s: string | null | undefined) => s === "Session 1" || s === "Session 2";

/** "Full day", "Half day (Session 1)", "Half day (Session 2)". */
export function leaveSessionLabel(s: string | null | undefined): string {
  return isHalfDaySession(s) ? `Half day (${s})` : "Full day";
}

/** Days a leave covers: 0.5 for a half day, otherwise the calendar days from..to (both included). */
export function leaveDays(from: string, to: string, session: string | null | undefined): number {
  if (isHalfDaySession(session)) return 0.5;
  const d = Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000) + 1;
  return Number.isFinite(d) && d > 0 ? d : 1;
}

/**
 * Checks the session sent by a form or the app. Missing means a full day (older app versions send none).
 * Returns the session, or an error text.
 */
export function readLeaveSession(raw: unknown, from: string, to: string): { session: LeaveSession } | { error: string } {
  if (raw === undefined || raw === null || raw === "") return { session: LEAVE_SESSION_DEFAULT };
  if (!isLeaveSession(raw)) return { error: "Leave must be Full Day, Session 1 or Session 2." };
  if (isHalfDaySession(raw) && from !== to) return { error: "A half day leave is for one day only: the From and To dates must be the same." };
  return { session: raw };
}
