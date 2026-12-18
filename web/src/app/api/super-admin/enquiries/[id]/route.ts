import { dbError } from "@/lib/dbErrors";
import { notifyEnquiryDone } from "@/lib/staffNotify";
import { getSession } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    if (!["New", "Contacted"].includes(b.status)) return NextResponse.json({ error: "Unknown status." }, { status: 400 });
    await pool.query(`UPDATE admission_enquiries SET status=$1 WHERE id=$2`, [b.status, id]);
    if (b.status === "Contacted") {
      const e = (await pool.query(`SELECT student_name FROM admission_enquiries WHERE id=$1`, [id])).rows[0] as { student_name?: string } | undefined;
      await notifyEnquiryDone(String(e?.student_name || "An"), await getSession(req));
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    await pool.query(`DELETE FROM admission_enquiries WHERE id=$1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
