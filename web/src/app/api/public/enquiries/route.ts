import { tooLong } from "@/lib/validate";
import { notifyEnquiryNew } from "@/lib/staffNotify";
import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";

export async function POST(req: NextRequest) {
  await runMigrations();
  try {
    const b = await req.json();
    if (!b.studentName || !b.parentName || !b.phone) {
      return NextResponse.json({ error: "Missing required fields: studentName, parentName, phone" }, { status: 400 });
    }
    if (!/^\d{10}$/.test(String(b.phone).trim())) return NextResponse.json({ error: "Enter a valid 10-digit phone number." }, { status: 400 });
    if (tooLong(b.studentName, 100) || tooLong(b.parentName, 100) || tooLong(b.classApplyingFor, 50)) return NextResponse.json({ error: "One of the entries is too long." }, { status: 400 });
    const r = await pool.query(
      `INSERT INTO admission_enquiries (student_name, parent_name, phone, class_applying_for, status)
       VALUES ($1,$2,$3,$4,'New') RETURNING id`,
      [String(b.studentName).trim(), String(b.parentName).trim(), String(b.phone).trim(), b.classApplyingFor || null]
    );
    await notifyEnquiryNew(String(b.studentName).trim());
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return dbError(e);
  }
}
