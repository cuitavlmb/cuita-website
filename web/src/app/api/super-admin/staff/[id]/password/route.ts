import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { friendlyDbError } from "@/lib/dbErrors";
import { revokeSessions } from "@/lib/auth";
import { randomSuffix } from "@/lib/passwords";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await runMigrations();
    const staffRes = await pool.query(`SELECT id, staff_id, name, role FROM staff WHERE id=$1`, [id]);
    const staff = staffRes.rows[0] as { id: number; staff_id: string; name: string; role: string } | undefined;
    if (!staff) return NextResponse.json({ error: "Staff not found" }, { status: 404 });
    if (staff.role !== "Accountant") {
      return NextResponse.json({ error: "Only Accountant staff have a login to generate" }, { status: 400 });
    }

    const password = `${staff.staff_id}@${randomSuffix(10)}`;
    const passwordHash = await bcrypt.hash(password, 10);

    // Upsert keyed on `username` (the column the UNIQUE constraint actually
    // protects) instead of a check-then-branch keyed on staff_id — a stale
    // admin_logins row can be left holding this staff member's username (e.g.
    // orphaned from a deleted staff row), which the old SELECT-then-INSERT
    // logic didn't detect and crashed on.
    await pool.query(
      `INSERT INTO admin_logins (username, password_hash, staff_id, name, role, is_active)
       VALUES ($1,$2,$3,$4,'accountant',1)
       ON CONFLICT (username) DO UPDATE SET
         password_hash = excluded.password_hash,
         staff_id      = excluded.staff_id,
         name          = excluded.name,
         is_active     = 1`,
      [staff.staff_id, passwordHash, id, staff.name]
    );

    await revokeSessions("accountant", String(staff.staff_id));
    return NextResponse.json({ ok: true, username: staff.staff_id, password });
  } catch (e: any) {
    const { status, message } = friendlyDbError(e);
    return NextResponse.json({ error: message }, { status });
  }
}
