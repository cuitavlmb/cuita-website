import { RULES, schoolDate } from "@/config/school.config";
import { randomSuffix } from "@/lib/passwords";
import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { canSeeSalary } from "@/lib/salaryScope";
import { getSession } from "@/lib/auth";

type Ctx = { params: Promise<{ id: string }> };

// New logins get an unguessable password; the super admin uses Generate Password to hand one out.
// — swap this out once the real user-management flow is defined.
async function provisionAccountantLogin(client: any, staffId: number, staffCode: string, name: string) {
  if (!staffCode) return;
  const existing = await client.query(`SELECT id FROM admin_logins WHERE staff_id=$1`, [staffId]);
  if (existing.rows.length > 0) {
    await client.query(`UPDATE admin_logins SET name=$1, is_active=true WHERE staff_id=$2`, [name, staffId]);
    return;
  }
  const passwordHash = await bcrypt.hash(randomSuffix(24), RULES.bcryptCost);   // unguessable: the super admin presses Generate Password to give one out
  await client.query(
    `INSERT INTO admin_logins (username, password_hash, staff_id, name, role, is_active)
     VALUES ($1,$2,$3,$4,'accountant',true) ON CONFLICT (username) DO NOTHING`,
    [staffCode, passwordHash, staffId, name]
  );
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await runMigrations();
    const b = await req.json();
    // no stray spaces in names: receipts and reports match the accountant by this exact name
    if (typeof b.name === "string") b.name = b.name.trim().replace(/\s+/g, " ");
    const me = await getSession(req);
    if (me?.role === "accountant") {
      // an accountant edits only his own basic details: name, phone, e-mail, address (never role, salary, joining date)
      if (Number(me.staffDbId) !== Number(id)) return NextResponse.json({ error: "You can edit only your own details." }, { status: 403 });
      const when = schoolDate();
      const by = me.name;
      await pool.query(`UPDATE staff SET name=$1, phone=$2, email=$3, address=$4, last_edited_by=$5, last_edited_at=$6 WHERE id=$7`, [b.name, b.phone || "", b.email || null, b.address || "", by, when, id]);
      await pool.query(`UPDATE admin_logins SET name=$1 WHERE staff_id=$2`, [b.name, id]);
      if (b.changes) await pool.query(`INSERT INTO edit_history (entity_type, entity_id, timestamp, edited_by, changes) VALUES ('staff',$1,CURRENT_TIMESTAMP,$2,$3)`, [id, by, b.changes]);
      return NextResponse.json({ ok: true });
    }
    if (b.role === "Accountant" && !(await canSeeSalary(req))) return NextResponse.json({ error: "Only the super admin can create or change an accountant." }, { status: 403 });
    const now = schoolDate();
    const editedBy = b.editedBy || "Super Admin";
    const seeSalary = await canSeeSalary(req);   // read the login BEFORE taking the database lock (the check itself queries the database)
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existingStaff = await client.query(`SELECT staff_id FROM staff WHERE id=$1`, [id]);
      const staffCode = existingStaff.rows[0]?.staff_id;
      await client.query(`
        UPDATE staff SET name=$1, role=$2, phone=$3, email=$4, joining_date=$5, salary=COALESCE($6, salary), address=$7, assigned_to=$8, school=$9, last_edited_by=$10, last_edited_at=$11
        WHERE id=$12
      `, [b.name, b.role||"Other", b.phone||"", b.email||null, b.joiningDate, seeSalary ? (b.salary||0) : null, b.address||"", b.assignedTo||null, b.school||null, editedBy, now, id]);
      if (b.changes) {
        await client.query(`INSERT INTO edit_history (entity_type, entity_id, timestamp, edited_by, changes) VALUES ('staff',$1,CURRENT_TIMESTAMP,$2,$3)`, [id, editedBy, b.changes]);
      }
      if (b.role === "Accountant") {
        await provisionAccountantLogin(client, Number(id), staffCode, b.name);
      } else {
        await client.query(`UPDATE admin_logins SET is_active=false WHERE staff_id=$1`, [id]);
      }
      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query(`SELECT name FROM staff WHERE id=$1`, [id]);
      const name = existing.rows[0]?.name;
      await client.query(`DELETE FROM staff WHERE id=$1`, [id]);
      // Routes reference a driver by name (no foreign key) — clear any route still
      // naming this staff member as driver so a deleted driver can't linger in the UI.
      if (name) {
        await client.query(`UPDATE routes SET driver_name='', driver_phone='' WHERE driver_name=$1`, [name]);
      }
      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); }
  } catch (e: any) {
    return dbError(e);
  }
}
