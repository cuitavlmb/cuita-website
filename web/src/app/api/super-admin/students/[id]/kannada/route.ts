import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { runMigrations } from "@/lib/migrate";
import { dbError } from "@/lib/dbErrors";
import { loadStudent } from "@/lib/pdfData";
import { suggestStudentKn, type StudentKn } from "@/lib/kannadaTransliterate";

export const dynamic = "force-dynamic";

const COLS: [keyof StudentKn, string, string][] = [
  ["name", "name_kn", "nameKn"], ["father", "father_name_kn", "fatherNameKn"], ["mother", "mother_name_kn", "motherNameKn"],
  ["village", "village_kn", "villageKn"], ["taluk", "taluk_kn", "talukKn"], ["district", "district_kn", "districtKn"],
];

/** What is saved on the student, and the automatic suggestion for every field (used to prefill the Edit form). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const s = await loadStudent(id);
    if (!s) return NextResponse.json({ error: "Student not found" }, { status: 404 });
    const saved = Object.fromEntries(COLS.map(([k, , prop]) => [k, String((s as unknown as Record<string, unknown>)[prop] ?? "")])) as unknown as StudentKn;
    return NextResponse.json({ saved, suggested: suggestStudentKn(s) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    return dbError(e);
  }
}

/** Saves only the six Kannada fields; nothing else on the student changes. A field that is not sent is left as it is. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await runMigrations();
    const { id } = await params;
    const b = await req.json().catch(() => ({}));
    const sets: string[] = [], vals: unknown[] = [];
    for (const [key, col] of COLS) {
      if (b[key] === undefined) continue;
      sets.push(`${col} = $${sets.length + 1}`);
      vals.push(String(b[key] ?? "").replace(/\s+/g, " ").trim().slice(0, 120));
    }
    if (sets.length === 0) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
    const r = await pool.query(`UPDATE students SET ${sets.join(", ")} WHERE id = $${sets.length + 1}`, [...vals, id]);
    if (!r.rowCount) return NextResponse.json({ error: "Student not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return dbError(e);
  }
}
