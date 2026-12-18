import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { revokeSessions } from "@/lib/auth";
import { randomSuffix } from "@/lib/passwords";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await runMigrations();
    const teacherRes = await pool.query(`SELECT id, teacher_id, name FROM teachers WHERE id=$1`, [id]);
    const teacher = teacherRes.rows[0] as { id: number; teacher_id: string; name: string } | undefined;
    if (!teacher) return NextResponse.json({ error: "Teacher not found" }, { status: 404 });

    const password = `${teacher.teacher_id}@${randomSuffix(10)}`;
    const passwordHash = await bcrypt.hash(password, 10);

    const existing = await pool.query(`SELECT id FROM teacher_logins WHERE teacher_id=$1`, [id]);
    if (existing.rows.length > 0) {
      await pool.query(`UPDATE teacher_logins SET password_hash=$1, username=$2, is_active=1 WHERE teacher_id=$3`, [passwordHash, teacher.teacher_id, id]);
    } else {
      await pool.query(
        `INSERT INTO teacher_logins (username, password_hash, teacher_id, name, is_active) VALUES ($1,$2,$3,$4,1)`,
        [teacher.teacher_id, passwordHash, id, teacher.name]
      );
    }

    await revokeSessions("teacher", String(id));
    return NextResponse.json({ ok: true, username: teacher.teacher_id, password });
  } catch (e: any) {
    return dbError(e);
  }
}
