import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getTeacherAssignedClasses } from "@/lib/teacherScope";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { revokeSessions } from "@/lib/auth";
import { randomSuffix } from "@/lib/passwords";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await runMigrations();

    const studentRes = await pool.query(
      `SELECT father_phone, father_name, class FROM students WHERE id=$1`,
      [id]
    );
    const student = studentRes.rows[0] as { father_phone: string; father_name: string; class: string } | undefined;
    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 });

    // a teacher may reset a parent password only for a class they teach
    const sess = await getSession(req);
    if (sess?.role === "teacher" && !(await getTeacherAssignedClasses(sess.teacherDbId as number)).includes(String(student.class)))
      return NextResponse.json({ error: "You can only reset passwords for parents of your own classes." }, { status: 403 });

    const phone = student.father_phone;
    const name = student.father_name || "Parent";
    if (!phone) return NextResponse.json({ error: "No phone number on file for this guardian" }, { status: 400 });

    const password = `${phone}@${randomSuffix(10)}`;
    const passwordHash = await bcrypt.hash(password, 10);

    const existing = await pool.query(`SELECT username FROM parent_logins WHERE username=$1`, [phone]);
    if (existing.rows.length > 0) {
      await pool.query(`UPDATE parent_logins SET password_hash=$1, is_active=1 WHERE username=$2`, [passwordHash, phone]);
    } else {
      await pool.query(
        `INSERT INTO parent_logins (username, password_hash, name, is_active) VALUES ($1,$2,$3,1)`,
        [phone, passwordHash, name]
      );
    }

    await revokeSessions("parent", String(phone));
    await pool.query(`DELETE FROM mobile_sessions WHERE phone=$1`, [phone]);
    return NextResponse.json({ ok: true, username: phone, password });
  } catch (e: any) {
    return dbError(e);
  }
}
