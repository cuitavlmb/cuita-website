// Teacher and staff attendance statuses (not students: their list is ATTENDANCE_STATUSES in validate.ts).
//   Present          -> P
//   Absent           -> FA, full day absent (the stored value stays "Absent" so older records keep their meaning)
//   Half Day Absent  -> HA, half day absent (counts as half a day for salary)

export const STAFF_ATT_STATUSES = ["Present", "Absent", "Half Day Absent"] as const;
export type StaffAttStatus = (typeof STAFF_ATT_STATUSES)[number];
export const HALF_DAY_ABSENT: StaffAttStatus = "Half Day Absent";

export const isStaffAttStatus = (s: unknown): s is StaffAttStatus =>
  typeof s === "string" && (STAFF_ATT_STATUSES as readonly string[]).includes(s);

/** P / FA / HA ("" for anything else, e.g. not marked). */
export function staffAttShort(s: string | null | undefined): "P" | "FA" | "HA" | "" {
  return s === "Present" ? "P" : s === "Absent" ? "FA" : s === HALF_DAY_ABSENT ? "HA" : "";
}

/** Readable text for messages: "Present", "Full day absent (FA)", "Half day absent (HA)". */
export function staffAttLabel(s: string | null | undefined): string {
  return s === "Absent" ? "Full day absent (FA)" : s === HALF_DAY_ABSENT ? "Half day absent (HA)" : String(s ?? "");
}

/** Days of absence a status stands for: FA 1, HA 0.5, anything else 0. */
export function absentWeight(s: string | null | undefined): number {
  return s === "Absent" ? 1 : s === HALF_DAY_ABSENT ? 0.5 : 0;
}

/** SQL expression giving the absent days of a status column (FA 1, HA 0.5). */
export const absentDaysSql = (col: string) => `CASE ${col} WHEN 'Absent' THEN 1 WHEN '${HALF_DAY_ABSENT}' THEN 0.5 ELSE 0 END`;
