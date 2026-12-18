import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

const DEFAULT_EXAM_TYPES = [
  "FA-1", "FA-2", "SA-1", "FA-3", "FA-4", "SA-2",
  "State Level Preparatory", "District Level", "Taluk Level",
  "College Level-1", "College Level-2", "College Level-3",
];

// Unlike the rest of DEFAULT_EXAM_TYPES (freely deletable once seeded), the core
// FA/SA cycle is permanent and can never be renamed or deleted, even via direct
// API calls — mirrors the disabled state in ManageExamsTab (ExamManagement.tsx).
const LOCKED_EXAM_TYPES = ["FA-1", "FA-2", "SA-1", "FA-3", "FA-4", "SA-2"];

async function ensureTable() {
  // Seed the defaults only once, ever. A marker in system_settings prevents the
  // hardcoded defaults from reappearing if an admin deliberately deletes every
  // exam — after first run the list is fully admin-controlled.
  await pool.query(`CREATE TABLE IF NOT EXISTS system_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  const seeded = await pool.query(`SELECT value FROM system_settings WHERE key = 'exam_types_seeded'`);
  if (seeded.rows.length > 0) return;
  const count = await pool.query(`SELECT COUNT(*) AS count FROM exam_types`);
  if (parseInt((count.rows[0] as any).count, 10) === 0) {
    for (let i = 0; i < DEFAULT_EXAM_TYPES.length; i++) {
      await pool.query(
        `INSERT INTO exam_types (name, sort_order) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING`,
        [DEFAULT_EXAM_TYPES[i], i]
      );
    }
  }
  await pool.query(
    `INSERT INTO system_settings (key, value) VALUES ('exam_types_seeded','1') ON CONFLICT (key) DO NOTHING`
  );
}

export async function GET() {
  try {
    await ensureTable();
    const rows = await pool.query(`SELECT id, name FROM exam_types ORDER BY sort_order, id`);
    return NextResponse.json({ examTypes: rows.rows.map((r: any) => r.name) });
  } catch (e: any) {
    return NextResponse.json({ examTypes: [], error: safeMessage(e) });
  }
}

async function timetableCount(name: string): Promise<number> {
  const r = await pool.query(`SELECT COUNT(*) AS count FROM exam_timetables WHERE exam_name = $1`, [name]);
  return parseInt((r.rows[0] as any).count, 10) || 0;
}

async function examExists(name: string): Promise<boolean> {
  const r = await pool.query(`SELECT 1 FROM exam_types WHERE name = $1 LIMIT 1`, [name]);
  return r.rows.length > 0;
}

export async function POST(req: NextRequest) {
  try {
    await ensureTable();
    const { name } = await req.json();
    const trimmed = (name ?? "").trim();
    if (!trimmed) return NextResponse.json({ error: "name required" }, { status: 400 });
    if (await examExists(trimmed)) {
      return NextResponse.json({ error: `"${trimmed}" already exists.` }, { status: 400 });
    }
    const max = await pool.query(`SELECT COALESCE(MAX(sort_order), -1) AS max FROM exam_types`);
    const nextOrder = (parseInt((max.rows[0] as any).max, 10) || 0) + 1;
    await pool.query(
      `INSERT INTO exam_types (name, sort_order) VALUES ($1, $2)`,
      [trimmed, nextOrder]
    );
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    await ensureTable();
    const { oldName, newName } = await req.json();
    const from = (oldName ?? "").trim();
    const to = (newName ?? "").trim();
    if (!from || !to) return NextResponse.json({ error: "oldName and newName required" }, { status: 400 });
    if (from === to) return NextResponse.json({ ok: true });
    if (!(await examExists(from))) {
      return NextResponse.json({ error: `"${from}" not found.` }, { status: 400 });
    }
    if (LOCKED_EXAM_TYPES.includes(from)) {
      return NextResponse.json({ error: `Cannot edit — "${from}" is a default exam type.` }, { status: 400 });
    }
    const used = await timetableCount(from);
    if (used > 0) {
      return NextResponse.json(
        { error: `Cannot edit — ${used} timetable(s) use this exam.` },
        { status: 400 }
      );
    }
    if (await examExists(to)) {
      return NextResponse.json({ error: `"${to}" already exists.` }, { status: 400 });
    }
    await pool.query(`UPDATE exam_types SET name = $1 WHERE name = $2`, [to, from]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureTable();
    const { name } = await req.json();
    const trimmed = (name ?? "").trim();
    if (!trimmed) return NextResponse.json({ error: "name required" }, { status: 400 });
    if (LOCKED_EXAM_TYPES.includes(trimmed)) {
      return NextResponse.json({ error: `Cannot delete — "${trimmed}" is a default exam type.` }, { status: 400 });
    }
    const used = await timetableCount(trimmed);
    if (used > 0) {
      return NextResponse.json(
        { error: `Cannot delete — ${used} timetable(s) use this exam.` },
        { status: 400 }
      );
    }
    await pool.query(`DELETE FROM exam_types WHERE name = $1`, [trimmed]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return dbError(e);
  }
}
