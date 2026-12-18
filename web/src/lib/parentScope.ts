import pool from "./db";

// A parent is identified by guardian phone number — one phone may match multiple
// student rows (siblings). That match IS the parent-child link, no junction table.
export async function getParentChildren(phone: string) {
  const r = await pool.query(
    `SELECT s.*,
       COALESCE(json_group_array(json_object('id',scf.id,'student_id',scf.student_id,'name',scf.name,'amount',scf.amount,'discount',scf.discount) ORDER BY scf.id) FILTER (WHERE scf.id IS NOT NULL), '[]') AS custom_fees,
       COALESCE(fc_sum.fees_paid, 0) AS fees_paid,
       (
         SELECT t.name FROM class_teacher ct
         JOIN teachers t ON t.id = ct.teacher_id
         WHERE ct.class_id = s.class AND ct.section = s.section
         LIMIT 1
       ) AS class_teacher_name
     FROM students s
     LEFT JOIN student_custom_fees scf ON scf.student_id = s.id
     LEFT JOIN (SELECT student_id, SUM(amount) AS fees_paid FROM fee_collections GROUP BY student_id) fc_sum ON fc_sum.student_id = s.id
     WHERE s.is_active = true AND (s.father_phone = $1 OR s.mother_phone = $1)
     GROUP BY s.id, fc_sum.fees_paid
     ORDER BY s.class, s.section, s.roll_no`,
    [phone]
  );
  return r.rows.map((row: any) => ({
    ...row,
    custom_fees: row.custom_fees ? JSON.parse(row.custom_fees) : [],
    fee_edits: row.fee_edits ? JSON.parse(row.fee_edits) : [],
  }));
}

export async function getParentName(phone: string): Promise<string> {
  const r = await pool.query(`SELECT name FROM parent_logins WHERE username=$1`, [phone]);
  return (r.rows[0]?.name as string) || "Parent";
}

// Looks up the current homeroom teacher for a student's class+section, used to
// route a new parent message to the right teacher inbox at send time.
export async function getHomeroomTeacherId(classId: string, section: string): Promise<number | null> {
  const r = await pool.query(
    `SELECT teacher_id FROM class_teacher WHERE class_id=$1 AND section=$2 LIMIT 1`,
    [classId, section]
  );
  return r.rows[0]?.teacher_id ?? null;
}
