import { safeMessage } from "@/lib/dbErrors";
import { getSession } from "@/lib/auth";
import { getParentChildren } from "@/lib/parentScope";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { withoutSalary } from "@/lib/salaryScope";

function parseJSON<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== "string") return value as T;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

const ROUTES_WITH_STOP_FEES = `
  SELECT r.*,
    COALESCE((SELECT COUNT(*) FROM students s WHERE s.transport_route_id = r.id AND s.has_transport AND s.is_active), 0) AS occupied_seats,
    COALESCE((
      SELECT json_group_array(json_object('class', rfbc.class, 'monthlyFee', rfbc.monthly_fee) ORDER BY rfbc.class)
      FROM route_fee_by_class rfbc WHERE rfbc.route_id = r.id
    ), '[]') AS fee_by_class,
    COALESCE((
      SELECT json_group_array(json_object('stopName', rsf.stop_name, 'class', rsf.class, 'monthlyFee', rsf.monthly_fee))
      FROM route_stop_fee rsf WHERE rsf.route_id = r.id
    ), '[]') AS stop_fees,
    COALESCE((
      SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
      FROM edit_history eh WHERE eh.entity_type='route' AND eh.entity_id=r.id
    ), '[]') AS edit_history
  FROM routes r ORDER BY r.route_no
`;

const ROUTES_WITHOUT_STOP_FEES = `
  SELECT r.*,
    COALESCE((SELECT COUNT(*) FROM students s WHERE s.transport_route_id = r.id AND s.has_transport AND s.is_active), 0) AS occupied_seats,
    COALESCE((
      SELECT json_group_array(json_object('class', rfbc.class, 'monthlyFee', rfbc.monthly_fee) ORDER BY rfbc.class)
      FROM route_fee_by_class rfbc WHERE rfbc.route_id = r.id
    ), '[]') AS fee_by_class,
    '[]' AS stop_fees,
    COALESCE((
      SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
      FROM edit_history eh WHERE eh.entity_type='route' AND eh.entity_id=r.id
    ), '[]') AS edit_history
  FROM routes r ORDER BY r.route_no
`;

export async function GET(req: NextRequest) {
  await runMigrations();
  try {
    const [students, teachers, staffs, feeCollections, expenditures] = await Promise.all([
      pool.query(`
        SELECT s.*,
          COALESCE(json_group_array(json_object('id',scf.id,'student_id',scf.student_id,'name',scf.name,'amount',scf.amount,'discount',scf.discount) ORDER BY scf.id) FILTER (WHERE scf.id IS NOT NULL), '[]') AS custom_fees,
          COALESCE((
            SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
            FROM edit_history eh WHERE eh.entity_type='student' AND eh.entity_id=s.id
          ), '[]') AS edit_history,
          COALESCE(fc_sum.fees_paid, 0) AS fees_paid,
          EXISTS(SELECT 1 FROM parent_logins pl WHERE pl.username = s.father_phone) AS father_has_login
        FROM students s
        LEFT JOIN student_custom_fees scf ON scf.student_id = s.id
        LEFT JOIN (SELECT student_id, SUM(amount) AS fees_paid FROM fee_collections GROUP BY student_id) fc_sum ON fc_sum.student_id = s.id
        WHERE s.is_active
        GROUP BY s.id, fc_sum.fees_paid
      `),
      pool.query(`
        SELECT t.*,
          COALESCE(json_group_array(DISTINCT tc.class_id) FILTER (WHERE tc.class_id IS NOT NULL), '[]') AS classes,
          COALESCE(json_group_array(DISTINCT json_object('classId',ct.class_id,'section',ct.section)) FILTER (WHERE ct.class_id IS NOT NULL), '[]') AS class_teacher_for,
          COALESCE((
            SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
            FROM edit_history eh WHERE eh.entity_type='teacher' AND eh.entity_id=t.id
          ), '[]') AS edit_history,
          EXISTS(SELECT 1 FROM teacher_logins tl WHERE tl.teacher_id = t.id) AS has_login
        FROM teachers t
        LEFT JOIN teacher_classes tc ON tc.teacher_id = t.id
        LEFT JOIN class_teacher ct ON ct.teacher_id = t.id
        GROUP BY t.id
      `),
      pool.query(`
        SELECT s.*,
          COALESCE((
            SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
            FROM edit_history eh WHERE eh.entity_type='staff' AND eh.entity_id=s.id
          ), '[]') AS edit_history,
          EXISTS(SELECT 1 FROM admin_logins al WHERE al.staff_id = s.id) AS has_login
        FROM staff s
      `),
      pool.query(`SELECT * FROM fee_collections ORDER BY date DESC`),
      pool.query(`
        SELECT e.*,
          COALESCE((
            SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
            FROM edit_history eh WHERE eh.entity_type='expenditure' AND eh.entity_id=e.id
          ), '[]') AS edit_history
        FROM expenditure_records e ORDER BY date DESC
      `),
    ]);

    // Routes query: try with stop_fees first; fall back if table not yet created
    let routes;
    try {
      routes = await pool.query(ROUTES_WITH_STOP_FEES);
    } catch {
      routes = await pool.query(ROUTES_WITHOUT_STOP_FEES);
    }

    const studentRows = (students.rows as any[]).map((r) => ({
      ...r,
      custom_fees: parseJSON(r.custom_fees, []),
      edit_history: parseJSON(r.edit_history, []),
      fee_edits: parseJSON(r.fee_edits, []),
    }));
    const teacherRows = (teachers.rows as any[]).map((r) => ({
      ...r,
      classes: parseJSON(r.classes, []),
      class_teacher_for: parseJSON(r.class_teacher_for, []),
      edit_history: parseJSON(r.edit_history, []),
    }));
    const staffRows = (staffs.rows as any[]).map((r) => ({
      ...r,
      edit_history: parseJSON(r.edit_history, []),
    }));
    const routeRows = (routes.rows as any[]).map((r) => ({
      ...r,
      areas: parseJSON(r.areas, []),
      fee_by_class: parseJSON(r.fee_by_class, []),
      stop_fees: parseJSON(r.stop_fees, []),
      edit_history: parseJSON(r.edit_history, []),
    }));
    const expenditureRows = (expenditures.rows as any[]).map((r) => ({
      ...r,
      edit_history: parseJSON(r.edit_history, []),
    }));

    // Teachers and parents get only what their screens need: no other children, no staff, no school finances.
    const sess = await getSession(req);
    if (sess?.role === "teacher" || sess?.role === "parent") {
      let kidIds: string[] = [];
      if (sess.role === "parent") kidIds = (await getParentChildren(sess.phone as string)).map((c: any) => String(c.id));
      const KEEP = ["id", "name", "teacher_id", "subject", "school", "classes", "class_teacher_for", "photo"];
      return NextResponse.json({
        students: [],
        teachers: teacherRows.map((t: any) => Object.fromEntries(KEEP.filter(k => k in t).map(k => [k, t[k]]))),
        staffs: [],
        routes: routeRows.map((r: any) => ({ ...r, edit_history: [] })),
        feeCollections: (feeCollections.rows as any[]).filter(c => kidIds.includes(String(c.student_id))),
        expenditures: [],
      });
    }
    return NextResponse.json({
      students: studentRows,
      teachers: sess?.role === "superadmin" ? teacherRows : withoutSalary(teacherRows),
      staffs: sess?.role === "superadmin" ? staffRows : withoutSalary(staffRows),
      routes: routeRows,
      feeCollections: feeCollections.rows,
      expenditures: expenditureRows,
    });
  } catch (e: any) {
    console.error("dashboard-stats DB error:", e.message);
    return NextResponse.json({
      error: safeMessage(e),
      students: [], teachers: [], staffs: [], routes: [],
      feeCollections: [], expenditures: [],
    }, { status: 200 });
  }
}
