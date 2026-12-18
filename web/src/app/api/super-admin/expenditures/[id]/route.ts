import { isMoney } from "@/lib/validate";
import { getSession } from "@/lib/auth";
import { notifyFinanceEdited } from "@/lib/staffNotify";
import { dbError } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { schoolDate, schoolTime } from "@/config/school.config";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  try {
    const b = await req.json();
    if (b.amount != null && (!isMoney(b.amount) || !(Number(b.amount) > 0))) return NextResponse.json({ error: "Amount must be a number greater than zero." }, { status: 400 });
    const editedBy = b.editedBy || "Super Admin";
    let after: (() => Promise<void>) | null = null;   // told after the connection is given back (never while it is held)
    const who = await getSession(req);   // read the login BEFORE taking the database connection (the check itself queries the database)
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`
        UPDATE expenditure_records SET date=$1, time=$2, description=$3, category=$4, amount=$5, paid_to=$6, payment_mode=$7, receipt_no=$8, remarks=$9
        WHERE id=$10
      `, [b.date || schoolDate(), b.time || schoolTime(), b.description||"", b.category||"Other", b.amount||0, b.paidTo||null, b.paymentMode||"Cash", b.receiptNo||null, b.remarks||null, id]);
      if (b.changes) {
        await client.query(`INSERT INTO edit_history (entity_type, entity_id, timestamp, edited_by, changes) VALUES ('expenditure',$1,CURRENT_TIMESTAMP,$2,$3)`, [id, editedBy, b.changes]);
      }
      await client.query("COMMIT");
      after = () => notifyFinanceEdited(`Expense "${b.description || id}" was edited (${b.changes || "details changed"}).`, who);
      return NextResponse.json({ ok: true });
    } catch (err) { await client.query("ROLLBACK"); throw err; }
    finally { client.release(); await after?.(); }
  } catch (e: any) {
    return dbError(e);
  }
}
