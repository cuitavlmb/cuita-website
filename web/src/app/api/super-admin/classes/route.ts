import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

// Deliberately targets class_structure, not the older school_classes table —
// class_structure is the one students.class, class_fee_structure.class,
// attendance_records.class_id, route_fee_by_class.class, subjects_by_class.class_id,
// and teacher_classes.class_id all have real enforced foreign keys to.
// school_classes has no FK relationships and is no longer read/written anywhere.

function slugify(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `class-${Date.now()}`;
}

export async function GET() {
  try {
    const rows = await pool.query(`SELECT id, name, sections, sort_order FROM class_structure ORDER BY sort_order, id`);
    const classes = rows.rows.map((r: any) => ({
      ...r,
      sections: r.sections ? JSON.parse(r.sections) : [],
    }));
    return NextResponse.json({ classes });
  } catch (e: any) {
    return NextResponse.json({ classes: [], error: safeMessage(e) });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name: string = (body.name ?? "").trim();
    if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

    const sections: string[] = Array.from(
      new Set((Array.isArray(body.sections) ? body.sections : []).map((s: string) => String(s).trim()).filter(Boolean))
    );
    if (sections.length === 0) return NextResponse.json({ error: "At least one section is required" }, { status: 400 });

    const isUpdate = !!body.id;
    const id: string = isUpdate ? body.id : slugify(name);

    if (isUpdate) {
      const existing = await pool.query(`SELECT sections FROM class_structure WHERE id=$1`, [id]);
      if (existing.rows.length === 0) return NextResponse.json({ error: "Class not found" }, { status: 404 });
      const previousSections: string[] = JSON.parse((existing.rows[0] as any).sections || "[]");
      const removedSections = previousSections.filter((s) => !sections.includes(s));

      for (const section of removedSections) {
        const r = await pool.query(`SELECT COUNT(*) as n FROM students WHERE class=$1 AND section=$2`, [id, section]);
        const n = parseInt((r.rows[0] as any).n, 10);
        if (n > 0) {
          return NextResponse.json(
            { error: `Cannot remove section "${section}" — ${n} student(s) are enrolled in it.` },
            { status: 400 }
          );
        }
      }
    }

    const sortOrder = body.sort_order ?? (isUpdate ? undefined : 99);
    if (isUpdate && sortOrder === undefined) {
      await pool.query(`UPDATE class_structure SET name=$1, sections=$2 WHERE id=$3`, [name, JSON.stringify(sections), id]);
    } else {
      await pool.query(
        `INSERT INTO class_structure (id, name, sections, sort_order) VALUES ($1,$2,$3,$4)
         ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, sections=EXCLUDED.sections, sort_order=EXCLUDED.sort_order`,
        [id, name, JSON.stringify(sections), sortOrder]
      );

      // A brand-new class has zero class_fee_structure rows, which makes it
      // invisible in Fee Structure Management (that screen only edits existing
      // rows, it has no "Add New" button) — seed blank (all-zero) rows for every
      // school × student type now, same id format the fee-structure route itself
      // uses, so the class shows up there immediately, ready to have real fees
      // entered, instead of needing a manual backfill script run.
      if (!isUpdate) {
        const schoolsRes = await pool.query(`SELECT name FROM schools`);
        const now = new Date().toISOString();
        for (const row of schoolsRes.rows as { name: string }[]) {
          for (const studentType of ["Regular", "New Admission"]) {
            const feeId = `${row.name}__${id}____${studentType}`.replace(/\s+/g, "_");
            await pool.query(
              `INSERT INTO class_fee_structure
                 (id, school, class, section, student_type,
                  application_fee, tuition_fee, development_fee,
                  last_updated_by, last_updated_at)
               VALUES ($1,$2,$3,'',$4,0,0,0,$5,$6)
               ON CONFLICT (school, class, student_type, section) DO NOTHING`,
              [feeId, row.name, id, studentType, "System", now]
            );
          }
        }
      }
    }
    return NextResponse.json({ ok: true, id });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const r = await pool.query(`SELECT COUNT(*) as n FROM students WHERE class=$1`, [id]);
    const n = parseInt((r.rows[0] as any).n, 10);
    if (n > 0) {
      return NextResponse.json({ error: `Cannot delete — ${n} student(s) are enrolled in this class.` }, { status: 400 });
    }

    // Zero students means nothing of real academic value is tied to this class —
    // fee-structure templates, attendance records, subject lists and teacher
    // assignments for it are just config/history, not student data, so they're
    // safe to purge along with the class itself rather than forcing the admin to
    // clear each one by hand first.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const feeIds = await client.query(`SELECT id FROM class_fee_structure WHERE class=$1`, [id]);
      const ids = feeIds.rows.map((row: any) => row.id);
      if (ids.length > 0) {
        await client.query(
          `DELETE FROM fee_structure_history WHERE fee_structure_id IN (${ids.map((_: unknown, i: number) => `$${i + 1}`).join(",")})`,
          ids
        );
      }
      await client.query(`DELETE FROM class_fee_structure WHERE class=$1`, [id]);
      await client.query(`DELETE FROM attendance_records WHERE class_id=$1`, [id]); // attendance_entries cascades
      await client.query(`DELETE FROM route_fee_by_class WHERE class=$1`, [id]);
      await client.query(`DELETE FROM subjects_by_class WHERE class_id=$1`, [id]);
      await client.query(`DELETE FROM teacher_classes WHERE class_id=$1`, [id]);
      await client.query(`DELETE FROM class_structure WHERE id=$1`, [id]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    // Defensive fallback in case some other, not-yet-known reference blocks the delete.
    const isFkError = /FOREIGN KEY|foreign key/i.test(e.message || "");
    const message = isFkError
      ? "Cannot delete — this class is still referenced by other records. Remove those first."
      : e.message || "Delete failed";
    return NextResponse.json({ error: message }, { status: isFkError ? 400 : 500 });
  }
}
