// The pending fee of every active student (or of one class / class-section): total fee (lib/feeCalc.ts, the same maths as
// the fee collection screen and the parent app) minus what has been paid, never below 0.
import pool from "./db";
import { runMigrations } from "./migrate";
import { calcStudentTotalFee, feeInputFromRow } from "./feeCalc";

export interface PendingFeeRow {
  id: number; studentId: string; name: string; classId: string; className: string; section: string; rollNo: string;
  totalFee: number; paid: number; pending: number; hasParentPhone: boolean;
  /** a parent of this student has the app with notifications on (a registered phone) */
  hasApp: boolean;
}

export async function pendingFeeRows(scope: { classId?: string | null; section?: string | null } = {}): Promise<PendingFeeRow[]> {
  await runMigrations();
  const where: string[] = ["s.is_active = true"];
  const params: unknown[] = [];
  if (scope.classId) { params.push(scope.classId); where.push(`s.class = $${params.length}`); }
  if (scope.classId && scope.section) { params.push(scope.section); where.push(`s.section = $${params.length}`); }
  const students = (await pool.query(`
    SELECT s.*, cs.name AS class_name, COALESCE(cs.sort_order, 999) AS class_order
    FROM students s LEFT JOIN class_structure cs ON cs.id = s.class
    WHERE ${where.join(" AND ")}`, params)).rows as any[];
  if (students.length === 0) return [];
  const custom = new Map<number, any[]>();
  for (const cf of (await pool.query(`SELECT student_id, name, amount, discount FROM student_custom_fees`)).rows as any[]) {
    const k = Number(cf.student_id);
    if (!custom.has(k)) custom.set(k, []);
    custom.get(k)!.push(cf);
  }
  const paid = new Map(((await pool.query(`SELECT student_id, COALESCE(SUM(amount),0) AS paid FROM fee_collections GROUP BY student_id`)).rows as any[])
    .map(r => [Number(r.student_id), Number(r.paid) || 0]));
  const withApp = new Set(((await pool.query(`SELECT DISTINCT phone FROM device_tokens`)).rows as any[]).map(r => String(r.phone)));
  const rows = students.map(s => {
    const totalFee = calcStudentTotalFee(feeInputFromRow({ ...s, custom_fees: custom.get(Number(s.id)) ?? [] }));
    const p = paid.get(Number(s.id)) ?? 0;
    return {
      id: Number(s.id), studentId: String(s.student_id ?? ""), name: String(s.name ?? ""),
      classId: String(s.class ?? ""), className: String(s.class_name ?? s.class ?? ""), section: String(s.section ?? ""), rollNo: String(s.roll_no ?? ""),
      totalFee, paid: p, pending: Math.max(0, Math.round(totalFee - p)),
      hasParentPhone: !!(String(s.father_phone ?? "").trim() || String(s.mother_phone ?? "").trim()),
      hasApp: [s.father_phone, s.mother_phone].some(p => withApp.has(String(p ?? "").trim())),
      order: Number(s.class_order),
    };
  });
  rows.sort((a, b) => a.order - b.order || a.classId.localeCompare(b.classId) || a.section.localeCompare(b.section) || a.name.localeCompare(b.name));
  return rows.map(({ order: _order, ...r }) => r);
}
