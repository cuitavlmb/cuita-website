import pool from "./db";
import { computeSalary, type MonthRef } from "./salary";
import { absentDaysSql, HALF_DAY_ABSENT } from "./staffAttendance";

// Builds the salary table for one month from the saved attendance (used by the list and, again, when paying: the
// amount is always worked out on the server, never taken from the browser).

export interface SalaryRow {
  personType: "teacher" | "staff";
  personId: number;
  code: string;
  name: string;
  role: string;
  present: number;
  /** absent days: FA + HA / 2 (for a paid month, the figure that was paid) */
  absent: number;
  /** days marked full day absent (FA) and half day absent (HA) in the month, from the saved attendance */
  fullAbsent: number;
  halfAbsent: number;
  paidLeave: number;
  cutoff: number;
  actual: number;
  payable: number;
  /** what the formula gives (differs from payable when the super admin edited the amount while paying) */
  calculatedPayable: number;
  daysInMonth: number;
  status: "Pending" | "Paid";
  paymentMode: string | null;
  paidAt: string | null;
}

export type Runner = (text: string, params?: unknown[]) => Promise<{ rows: any[] }>;

/** run = pool.query by default; inside a transaction pass the transaction client's query so nothing waits on the lock it holds. */
export async function salaryRows(m: MonthRef, run: Runner = (t, p) => pool.query(t, p)): Promise<SalaryRow[]> {
  const teachers = (await run(`
    SELECT t.id, t.teacher_id AS code, t.name, t.salary,
      COALESCE(SUM(CASE WHEN a.status='Present' THEN 1 ELSE 0 END),0) AS present,
      COALESCE(SUM(CASE WHEN a.status='Absent' THEN 1 ELSE 0 END),0) AS full_absent,
      COALESCE(SUM(CASE WHEN a.status='${HALF_DAY_ABSENT}' THEN 1 ELSE 0 END),0) AS half_absent,
      COALESCE(SUM(${absentDaysSql("a.status")}),0) AS absent
    FROM teachers t LEFT JOIN teacher_attendance a ON a.teacher_id = t.id AND a.date >= $1 AND a.date <= $2
    GROUP BY t.id ORDER BY t.name`, [m.first, m.last])).rows as any[];
  const staff = (await run(`
    SELECT s.id, s.staff_id AS code, s.name, s.role, s.salary,
      COALESCE(SUM(CASE WHEN a.status='Present' THEN 1 ELSE 0 END),0) AS present,
      COALESCE(SUM(CASE WHEN a.status='Absent' THEN 1 ELSE 0 END),0) AS full_absent,
      COALESCE(SUM(CASE WHEN a.status='${HALF_DAY_ABSENT}' THEN 1 ELSE 0 END),0) AS half_absent,
      COALESCE(SUM(${absentDaysSql("a.status")}),0) AS absent
    FROM staff s LEFT JOIN staff_attendance a ON a.staff_id = s.id AND a.date >= $1 AND a.date <= $2
    GROUP BY s.id ORDER BY s.name`, [m.first, m.last])).rows as any[];
  const paid = (await run(`SELECT person_type, person_id, payment_mode, paid_at, payable, calculated_payable, actual_salary, present, absent, paid_leave, cutoff FROM salary_payments WHERE month = $1`, [m.key])).rows as any[];
  const paidKey = new Map(paid.map(p => [`${p.person_type}:${p.person_id}`, p]));

  const mk = (type: "teacher" | "staff", r: any, role: string): SalaryRow => {
    const sal = Number(r.salary) || 0;
    const p = paidKey.get(`${type}:${r.id}`);
    const fullAbsent = Number(r.full_absent) || 0, halfAbsent = Number(r.half_absent) || 0;
    if (p) {
      // a paid month keeps the figures that were paid, even if the salary or attendance is edited afterwards
      return { personType: type, personId: r.id, code: r.code || "", name: r.name, role, present: p.present, absent: Number(p.absent), fullAbsent, halfAbsent, paidLeave: p.paid_leave, cutoff: p.cutoff, actual: p.actual_salary, payable: p.payable, calculatedPayable: p.calculated_payable ?? p.payable, daysInMonth: m.days, status: "Paid", paymentMode: p.payment_mode, paidAt: p.paid_at };
    }
    const c = computeSalary(sal, Number(r.absent), m.days);
    return { personType: type, personId: r.id, code: r.code || "", name: r.name, role, present: Number(r.present), absent: Number(r.absent), fullAbsent, halfAbsent, paidLeave: c.paidLeave, cutoff: c.cutoff, actual: sal, payable: c.payable, calculatedPayable: c.payable, daysInMonth: m.days, status: "Pending", paymentMode: null, paidAt: null };
  };
  return [...teachers.map(t => mk("teacher", t, "Teacher")), ...staff.map(s => mk("staff", s, s.role || "Staff"))];
}
