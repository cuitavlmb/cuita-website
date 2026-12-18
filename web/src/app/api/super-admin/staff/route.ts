import { RULES, schoolDate } from "@/config/school.config";
import { randomSuffix } from "@/lib/passwords";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { getSession } from "@/lib/auth";
import { canSeeSalary, withoutSalary } from "@/lib/salaryScope";

// New logins get an unguessable password; the super admin uses Generate Password to hand one out.
// — swap this out once the real user-management flow is defined.
async function provisionAccountantLogin(staffId: number, staffCode: string, name: string) {
  if (!staffCode) return;
  const existing = await pool.query(`SELECT id FROM admin_logins WHERE staff_id=$1`, [staffId]);
  if (existing.rows.length > 0) {
    await pool.query(`UPDATE admin_logins SET name=$1, is_active=true WHERE staff_id=$2`, [name, staffId]);
    return;
  }
  const passwordHash = await bcrypt.hash(randomSuffix(24), RULES.bcryptCost);   // unguessable: the super admin presses Generate Password to give one out
  await pool.query(
    `INSERT INTO admin_logins (username, password_hash, staff_id, name, role, is_active)
     VALUES ($1,$2,$3,$4,'accountant',true) ON CONFLICT (username) DO NOTHING`,
    [staffCode, passwordHash, staffId, name]
  );
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const school = searchParams.get("school");
    let where = "WHERE 1=1";
    const params: unknown[] = [];
    let i = 1;
    if (school) { where += ` AND s.school = $${i++}`; params.push(school); }
    const rows = await pool.query(`
      SELECT s.*,
        COALESCE((
          SELECT json_group_array(json_object('timestamp',eh.timestamp,'editedBy',eh.edited_by,'changes',eh.changes) ORDER BY eh.timestamp)
          FROM edit_history eh WHERE eh.entity_type='staff' AND eh.entity_id=s.id
        ), '[]') AS edit_history,
        EXISTS(SELECT 1 FROM admin_logins al WHERE al.staff_id = s.id) AS has_login
      FROM staff s ${where}
      ORDER BY s.school, s.role, s.name
    `, params);
    const staffs = (rows.rows as any[]).map((r) => ({
      ...r,
      edit_history: r.edit_history ? JSON.parse(r.edit_history) : [],
    }));
    if (await canSeeSalary(req)) return NextResponse.json({ staffs });
    // an accountant sees the other staff but not the other accountants; his own record is there to edit
    const me = await getSession(req);
    const visible = staffs.filter((r: any) => String(r.role).toLowerCase() !== "accountant" || (me?.role === "accountant" && Number(r.id) === Number(me.staffDbId)));
    return NextResponse.json({ staffs: withoutSalary(visible) });
  } catch (e: any) {
    return NextResponse.json({ staffs: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const b = await req.json();
    // no stray spaces in names: receipts and reports match the accountant by this exact name
    if (typeof b.name === "string") b.name = b.name.trim().replace(/\s+/g, " ");
    if (b.role === "Accountant" && !(await canSeeSalary(req))) return NextResponse.json({ error: "Only the super admin can create or change an accountant." }, { status: 403 });
    const now = schoolDate();
    const createdBy = b.createdBy || "Super Admin";
    // Insert first with a unique placeholder, then derive the canonical, incremental
    // staff ID from the actual row id (mirrors Student ID — always DB-correct).
    const r = await pool.query(`
      INSERT INTO staff (staff_id, name, role, phone, email, joining_date, salary, address, assigned_to, school, created_by, created_at, last_edited_by, last_edited_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id
    `, [`STF-TMP-${Date.now()}`, b.name, b.role||"Other", b.phone||"", b.email||null, b.joiningDate||now, (await canSeeSalary(req)) ? (b.salary||0) : 0, b.address||"", b.assignedTo||null, b.school||null, createdBy, now, createdBy, now]);
    const id = r.rows[0].id;
    const staffId = `STF-${String(id).padStart(5, "0")}`;
    await pool.query(`UPDATE staff SET staff_id=$1 WHERE id=$2`, [staffId, id]);
    if (b.role === "Accountant") {
      try { await provisionAccountantLogin(id, staffId, b.name); } catch { /* non-fatal */ }
    }
    return NextResponse.json({ id, staffId });
  } catch (e: any) {
    return dbError(e);
  }
}
