import pool from "./db";

// A teacher is "assigned" to a class either as a subject teacher (teacher_classes,
// class-only, no section) or as the class/homeroom teacher (class_teacher, with section).
// Both grant the teacher full visibility into that class's roster/attendance/marks.
export async function getTeacherAssignedClasses(teacherId: string | number): Promise<string[]> {
  const r = await pool.query(
    `SELECT DISTINCT class_id FROM (
       SELECT class_id FROM teacher_classes WHERE teacher_id=$1
       UNION
       SELECT class_id FROM class_teacher WHERE teacher_id=$1
     ) x`,
    [teacherId]
  );
  return r.rows.map((row: any) => row.class_id as string);
}

export async function getTeacherName(teacherId: string | number): Promise<string> {
  const r = await pool.query(`SELECT name FROM teachers WHERE id=$1`, [teacherId]);
  return (r.rows[0]?.name as string) || "Teacher";
}
