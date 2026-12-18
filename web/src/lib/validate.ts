// Small checks shared by the API routes. A failed check is the caller's mistake: the route answers 400 with a clear message.
export const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
export const isMoney = (v: unknown): boolean => typeof v === "number" ? Number.isFinite(v) : (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)));
export const tooLong = (v: unknown, max: number) => typeof v === "string" && v.length > max;
export const ATTENDANCE_STATUSES = ["Present", "Absent", "Late", "Holiday", "Leave", "Half Day"];
