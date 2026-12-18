// Salary rules (one place, no database): the month being paid, days in a month, paid leave and the deduction.
//
//   Payable = Actual - (Actual / days in the month) x (Absent - 1)      (one paid leave per month; never below 0 deduction)
//
// Absent = full days absent (FA) + half days absent (HA) / 2, so a half day takes only half a day's pay.
// Days nobody marked count as present: only days marked Absent (FA) or Half Day Absent (HA) are deducted.

export interface MonthRef { year: number; month: number; key: string; label: string; first: string; last: string; days: number }

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number) => String(n).padStart(2, "0");

/** 28 / 29 / 30 / 31 from the calendar (month is 1-12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The school's calendar date (India, UTC+5:30) of an instant, as YYYY-MM-DD. The server clock itself is UTC. */
export function schoolDate(now: Date = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}`;
}

/** Minutes since midnight in India time (for the daily reminder time). */
export function schoolMinutes(now: Date = new Date()): number {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

export function monthRef(year: number, month: number): MonthRef {
  const days = daysInMonth(year, month);
  return { year, month, key: `${year}-${pad(month)}`, label: `${MONTHS[month - 1]} ${year}`, first: `${year}-${pad(month)}-01`, last: `${year}-${pad(month)}-${pad(days)}`, days };
}

/** The month that is paid now: always the previous calendar month (it changes by itself on the 1st). */
export function payMonth(now: Date = new Date()): MonthRef {
  const [y, m] = schoolDate(now).split("-").map(Number);
  return m === 1 ? monthRef(y - 1, 12) : monthRef(y, m - 1);
}

export function parseMonthKey(key: string): MonthRef | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(key);
  return m ? monthRef(Number(m[1]), Number(m[2])) : null;
}

export interface SalaryResult { paidLeave: number; cutoff: number; payable: number }

/** actual = monthly salary, absent = absent days in the month (FA 1, HA 0.5, so it can end in .5), days = days in that month. */
export function computeSalary(actual: number, absent: number, days: number): SalaryResult {
  const a = Math.max(0, Number(actual) || 0);
  const ab = Math.max(0, Math.floor(2 * (Number(absent) || 0) + 1e-9) / 2);   // whole and half days only
  const paidLeave = Math.min(1, ab);
  const cutoff = Math.max(0, ab - 1);
  const deduction = days > 0 ? (a / days) * cutoff : 0;
  const payable = Math.max(0, Math.round(a - deduction));
  return { paidLeave, cutoff, payable };
}

/** "10:00 AM", "10:00", "9:5" ... -> "HH:MM" (24 h) or null when it is not a time. */
export function normalizeTime(input: string): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?\s*$/i.exec(String(input ?? ""));
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ap = m[3]?.toLowerCase();
  if (min > 59) return null;
  if (ap) { if (h < 1 || h > 12) return null; if (ap === "pm" && h !== 12) h += 12; if (ap === "am" && h === 12) h = 0; }
  if (h > 23) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** Whole days from one YYYY-MM-DD to another (to - from). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
}

/**
 * The reminder's date is the due date. Alerts start `daysBefore` days before it and keep coming every day, past the due
 * date too (overdue), until the reminder is marked Paid: has the window started by this school date?
 * (daysBefore 0 = starts on the due date.)
 */
export function reminderWindowCovers(dueDate: string, daysBefore: number, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return false;
  const left = daysBetween(today, dueDate);          // days still to go until the due date (negative = overdue)
  return left <= Math.max(0, Math.floor(daysBefore));
}
