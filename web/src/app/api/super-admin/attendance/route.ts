import { notifyStudents, notifyAllParents, notifyClass } from "@/lib/notify";
import { schoolDate } from "@/config/school.config";
import { ATTENDANCE_STATUSES } from "@/lib/validate";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { getSession } from "@/lib/auth";
import { getParentChildren } from "@/lib/parentScope";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { getTeacherAssignedClasses, getTeacherName } from "@/lib/teacherScope";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const classId = searchParams.get("class");
    const section = searchParams.get("section");
    const date    = searchParams.get("date");
    let teacherId = searchParams.get("teacherId");
    const studentId = searchParams.get("studentId");

    // a teacher only ever sees their own classes; a parent only their own child (identity comes from the login cookie)
    const sess = await getSession(req);
    if (sess?.role === "teacher") teacherId = String(sess.teacherDbId);
    else if (sess?.role === "parent") {
      const kids = await getParentChildren(sess.phone as string);
      if (!studentId || !kids.some((c: any) => String(c.id) === String(studentId))) return NextResponse.json({ error: "Not your child" }, { status: 403 });
      teacherId = null;
    }

    let assignedClasses: string[] | null = null;
    if (teacherId) {
      assignedClasses = await getTeacherAssignedClasses(teacherId);
      if (classId && !assignedClasses.includes(classId)) {
        return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
      }
    }

    let where = "WHERE 1=1";
    const params: unknown[] = [];
    let i = 1;
    if (classId) { where += ` AND ar.class_id = $${i++}`; params.push(classId); }
    if (section) { where += ` AND ar.section = $${i++}`; params.push(section); }
    if (date)    { where += ` AND ar.date = $${i++}`; params.push(date); }
    if (!classId && assignedClasses) {
      if (assignedClasses.length === 0) {
        where += ` AND 1=0`;
      } else {
        const placeholders = assignedClasses.map(() => `$${i++}`).join(",");
        where += ` AND ar.class_id IN (${placeholders})`;
        params.push(...assignedClasses);
      }
    }

    // Parent scope: only return records that actually have an entry for this child,
    // and strip every other student's entry out of the aggregated `entries` array —
    // a parent must never see classmates' attendance status.
    let entryJoin = "ae.attendance_record_id = ar.id";
    if (studentId) {
      where += ` AND ar.id IN (SELECT attendance_record_id FROM attendance_entries WHERE student_id = $${i})`;
      entryJoin += ` AND ae.student_id = $${i}`;
      params.push(studentId);
      i++;
    }

    const rows = await pool.query(`
      SELECT ar.*,
        COALESCE(json_group_array(json_object('id',ae.id,'studentId',ae.student_id,'status',ae.status) ORDER BY ae.student_id) FILTER (WHERE ae.id IS NOT NULL), '[]') AS entries
      FROM attendance_records ar
      LEFT JOIN attendance_entries ae ON ${entryJoin}
      ${where}
      GROUP BY ar.id
      ORDER BY ar.date DESC
    `, params);
    const records = (rows.rows as any[]).map((r) => ({
      ...r,
      entries: r.entries ? JSON.parse(r.entries) : [],
    }));
    return NextResponse.json({ records });
  } catch (e: any) {
    return NextResponse.json({ records: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const now = schoolDate();
    const sess = await getSession(req);
    if (sess?.role === "teacher") b.teacherId = sess.teacherDbId;

    let markedBy = b.markedBy || "Super Admin";
    if (b.teacherId) {
      const assigned = await getTeacherAssignedClasses(b.teacherId);
      if (!assigned.includes(b.classId)) {
        return NextResponse.json({ error: "Not assigned to this class" }, { status: 403 });
      }
      markedBy = await getTeacherName(b.teacherId);
    }

    const cls = (await pool.query(`SELECT id FROM class_structure WHERE id=$1`, [b.classId])).rows[0];
    if (!cls) return NextResponse.json({ error: "Unknown class." }, { status: 400 });
    const seen = new Set<string>();
    for (const entry of (b.entries || [])) {
      if (!ATTENDANCE_STATUSES.includes(entry.status || "Present")) return NextResponse.json({ error: "Unknown attendance status." }, { status: 400 });
      if (seen.has(String(entry.studentId))) return NextResponse.json({ error: "A student appears twice in the same attendance sheet." }, { status: 400 });
      seen.add(String(entry.studentId));
      const st = (await pool.query(`SELECT class, section, has_navodaya FROM students WHERE id=$1`, [entry.studentId])).rows[0] as any;
      if (!st) return NextResponse.json({ error: "Student not found." }, { status: 404 });
      const inClass = String(st.class) === String(b.classId) || (String(b.classId) === "navodaya" && st.has_navodaya);
      if (!inClass || (String(st.class) === String(b.classId) && String(st.section) !== String(b.section))) return NextResponse.json({ error: "A student on the sheet is not in this class and section." }, { status: 400 });
    }

    // Notifications are sent AFTER the database lock is released (they use the same lock: doing it inside the
    // transaction would wait for itself forever and freeze the whole server).
    let after: (() => Promise<void>) | null = null;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query(`SELECT id FROM attendance_records WHERE date=$1 AND class_id=$2 AND section=$3`, [b.date||now, b.classId, b.section]);
      let recordId: number;
      if (existing.rows.length > 0) {
        recordId = existing.rows[0].id as number;
        await client.query(`UPDATE attendance_records SET marked_by=$1, marked_at=CURRENT_TIMESTAMP WHERE id=$2`, [markedBy, recordId]);
        await client.query(`DELETE FROM attendance_entries WHERE attendance_record_id=$1`, [recordId]);
      } else {
        const r = await client.query(`INSERT INTO attendance_records (date, class_id, section, marked_by, marked_at) VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP) RETURNING id`,
          [b.date||now, b.classId, b.section, markedBy]);
        recordId = r.rows[0].id as number;
      }
      for (const entry of (b.entries || [])) {
        await client.query(`INSERT INTO attendance_entries (attendance_record_id, student_id, status) VALUES ($1,$2,$3)`,
          [recordId, entry.studentId, entry.status||"Present"]);
      }
      await client.query("COMMIT");
      const day = b.date || now;
      after = () => notifyStudents((b.entries || []).map((e: any) => ({
        studentId: Number(e.studentId), type: "attendance" as const, title: "Attendance",
        body: `{name} was marked ${e.status || "Present"} on ${day}.`, key: `att-${e.studentId}-${day}`,
      })));
      return NextResponse.json({ id: recordId });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); if (after) await after(); }
  } catch (e: any) {
    return dbError(e);
  }
}
