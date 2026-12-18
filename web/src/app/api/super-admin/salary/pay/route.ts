import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";
import { isMoney } from "@/lib/validate";
import { requireSession } from "@/lib/auth";
import { payMonth, schoolDate } from "@/lib/salary";
import { salaryRows } from "@/lib/salaryData";

// "Make a Payment" (super admin only). The amount is worked out here from the saved attendance and the salary on file.
// The super admin may EDIT the amount in the payment popup: `amount` (whole rupees, above 0, up to 1 crore) is then paid instead,
// and the formula's amount is kept in calculated_payable. Without `amount` the calculated amount is paid.
// In one transaction: one salary_payments row (unique per person and month, so it can only ever be paid once) and one
// expenditure record (category "Staff & Salary") that the Finance totals pick up by themselves.
export async function POST(req: NextRequest) {
  try {
    await runMigrations();
    const auth = await requireSession(req, ["superadmin"]);
    if (!auth.ok) return auth.response;
    const b = await req.json().catch(() => ({}));
    const personType = b.personType === "teacher" ? "teacher" : b.personType === "staff" ? "staff" : null;
    const personId = Number(b.personId);
    if (!personType || !Number.isInteger(personId)) return NextResponse.json({ error: "Choose the teacher or staff member to pay." }, { status: 400 });
    const mode = String(b.paymentMode ?? "").trim();
    if (!mode) return NextResponse.json({ error: "Choose a payment mode." }, { status: 400 });
    const allowed = (await pool.query(`SELECT name FROM payment_modes WHERE for_expense = 1`)).rows.map((r: any) => String(r.name));
    if (allowed.length > 0 && !allowed.includes(mode)) return NextResponse.json({ error: "That payment mode is not available for expenses." }, { status: 400 });

    let override: number | null = null;
    if (b.amount !== undefined && b.amount !== null && b.amount !== "") {
      if (!isMoney(b.amount) || !(Number(b.amount) > 0)) return NextResponse.json({ error: "Amount must be a number greater than zero." }, { status: 400 });
      override = Math.round(Number(b.amount));
      if (override > 10_000_000) return NextResponse.json({ error: "Amount is too large (maximum ₹1,00,00,000)." }, { status: 400 });
    }

    const m = payMonth();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const rows = await salaryRows(m, (t, p) => client.query(t, p));
      const row = rows.find(r => r.personType === personType && r.personId === personId);
      if (!row) { await client.query("ROLLBACK"); return NextResponse.json({ error: "That person was not found." }, { status: 404 }); }
      if (row.status === "Paid") { await client.query("ROLLBACK"); return NextResponse.json({ error: `Salary for ${m.label} is already paid.` }, { status: 409 }); }
      if (override === null && !(row.payable > 0)) { await client.query("ROLLBACK"); return NextResponse.json({ error: "Nothing to pay: the salary on file is zero. Set the salary first." }, { status: 400 }); }

      const amount = override ?? row.payable;
      const edited = amount !== row.payable;
      const now = new Date();
      const paidAt = now.toISOString();
      const exp = await client.query(`
        INSERT INTO expenditure_records (date, time, description, category, amount, paid_to, payment_mode, added_by, remarks)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [schoolDate(now), now.toISOString().slice(11, 19), `Salary ${m.label} - ${row.name}`, "Staff & Salary", amount, row.name, mode, auth.session.name || "Super Admin",
         `${row.role}: ${row.present} present, ${row.absent} absent (${row.fullAbsent} FA + ${row.halfAbsent} HA), ${row.paidLeave} paid leave, ${row.cutoff} day(s) cut${edited ? `; amount edited from Rs ${row.payable} to Rs ${amount}` : ""}`]);
      const expId = exp.rows[0]?.id ?? null;
      await client.query(`
        INSERT INTO salary_payments (person_type, person_id, month, name, role, actual_salary, present, absent, paid_leave, cutoff, days_in_month, payable, calculated_payable, payment_mode, status, paid_by, paid_at, expenditure_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'Paid',$15,$16,$17)`,
        [personType, personId, m.key, row.name, row.role, row.actual, row.present, row.absent, row.paidLeave, row.cutoff, m.days, amount, row.payable, mode, auth.session.name || "Super Admin", paidAt, expId]);
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, month: m.key, name: row.name, payable: amount, calculatedPayable: row.payable, edited, expenditureId: expId });
    } catch (err: any) {
      await client.query("ROLLBACK");
      if (/UNIQUE/i.test(String(err?.message))) return NextResponse.json({ error: `Salary for ${m.label} is already paid.` }, { status: 409 });
      throw err;
    } finally { client.release(); }
  } catch (e: unknown) {
    return dbError(e);
  }
}
