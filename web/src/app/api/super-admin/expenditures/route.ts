import { isMoney } from "@/lib/validate";
import { notifyExpenseAdded } from "@/lib/staffNotify";
import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { schoolDate, schoolTime } from "@/config/school.config";
import { getSession } from "@/lib/auth";

export async function GET() {
  try {
    const rows = await pool.query(`SELECT * FROM expenditure_records ORDER BY date DESC, time DESC`);
    return NextResponse.json({ expenditures: rows.rows });
  } catch (e: any) {
    return NextResponse.json({ expenditures: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (!isMoney(b.amount) || !(Number(b.amount) > 0)) return NextResponse.json({ error: "Amount must be a number greater than zero." }, { status: 400 });
    const now = schoolDate();
    const timeNow = schoolTime();
    const r = await pool.query(`
      INSERT INTO expenditure_records (date, time, description, category, amount, paid_to, payment_mode, added_by, receipt_no, remarks)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id
    `, [b.date||now, b.time||timeNow, b.description||"", b.category||"Other", b.amount||0, b.paidTo||null, b.paymentMode||"Cash", b.addedBy||(await getSession(req))?.name||"Super Admin", b.receiptNo||null, b.remarks||null]);
    await notifyExpenseAdded({ description: String(b.description || ""), amount: Number(b.amount) }, await getSession(req));
    return NextResponse.json({ id: r.rows[0].id });
  } catch (e: any) {
    return dbError(e);
  }
}
