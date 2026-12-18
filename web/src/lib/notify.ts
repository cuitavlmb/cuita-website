import pool from "./db";
import { runMigrations } from "./migrate";
import { sendPushToPhones } from "./push";

// Parent notifications: one row in `notifications` per parent phone (and child), shown in the app's bell list, plus a
// push message to the phones that parent registered. Calling this from a route can never break that route: every error
// is swallowed here, the original action (attendance, marks, payment ...) has already been saved.

export type NotifType = "attendance" | "marks" | "event" | "fee" | "leave" | "reply" | "homework" | "remark";
export interface NotifItem {
  studentId: number;
  type: NotifType;
  title: string;
  body: string;
  /** a repeat of the same key within 10 minutes replaces the earlier notification instead of adding another */
  key?: string;
}

const phonesOf = (s: { father_phone?: string | null; mother_phone?: string | null }) =>
  [...new Set([s.father_phone, s.mother_phone].map(p => String(p ?? "").trim()).filter(Boolean))];

async function insertAndPush(rows: { phone: string; studentId: number | null; type: NotifType; title: string; body: string; key?: string }[]) {
  if (rows.length === 0) return;
  const pushes: Promise<void>[] = [];
  for (const r of rows) {
    if (r.key) {
      await pool.query(
        `DELETE FROM notifications WHERE phone=$1 AND dedupe_key=$2 AND created_at > datetime('now','-10 minutes')`,
        [r.phone, r.key],
      );
    }
    const ins = await pool.query(
      `INSERT INTO notifications (phone, student_id, type, title, body, dedupe_key) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [r.phone, r.studentId, r.type, r.title, r.body, r.key ?? null],
    );
    pushes.push(sendPushToPhones([r.phone], {
      title: r.title, body: r.body,
      data: { type: r.type, studentId: r.studentId == null ? "" : String(r.studentId), notificationId: String(ins.rows[0]?.id ?? "") },
    }));
  }
  // do not make the caller wait for Google; sendPushToPhones never throws
  void Promise.all(pushes);
}

/** Notify the parents of specific children (each item has its own text). */
export async function notifyStudents(items: NotifItem[]): Promise<void> {
  try {
    if (items.length === 0) return;
    await runMigrations();
    const ids = [...new Set(items.map(i => i.studentId))];
    const ph = ids.map((_, i) => `$${i + 1}`).join(",");
    const students = (await pool.query(`SELECT id, name, father_phone, mother_phone FROM students WHERE id IN (${ph})`, ids)).rows as any[];
    const byId = new Map(students.map(s => [Number(s.id), s]));
    const rows: Parameters<typeof insertAndPush>[0] = [];
    for (const it of items) {
      const s = byId.get(Number(it.studentId));
      if (!s) continue;
      const nm = String(s.name ?? "your child");
      const fill = (t: string) => t.split("{name}").join(nm);
      for (const phone of phonesOf(s)) rows.push({ phone, studentId: it.studentId, type: it.type, title: fill(it.title), body: fill(it.body), key: it.key });
    }
    await insertAndPush(rows);
  } catch (e) {
    console.error("[notify] failed:", (e as Error)?.message);
  }
}

/** Notify every active child's parents in one class and section with the same text. */
export async function notifyClass(classId: string, section: string, n: Omit<NotifItem, "studentId">): Promise<void> {
  try {
    await runMigrations();
    const kids = (await pool.query(`SELECT id FROM students WHERE is_active = true AND class=$1 AND section=$2`, [classId, section])).rows as any[];
    await notifyStudents(kids.map(k => ({ ...n, studentId: Number(k.id) })));
  } catch (e) {
    console.error("[notify] failed:", (e as Error)?.message);
  }
}

/** Notify every parent of the school (one notification per phone number) with the same text. */
export async function notifyAllParents(n: Omit<NotifItem, "studentId">): Promise<void> {
  try {
    await runMigrations();
    const kids = (await pool.query(`SELECT father_phone, mother_phone FROM students WHERE is_active = true`)).rows as any[];
    const phones = [...new Set(kids.flatMap(phonesOf))];
    await insertAndPush(phones.map(phone => ({ phone, studentId: null, type: n.type, title: n.title, body: n.body, key: n.key })));
  } catch (e) {
    console.error("[notify] failed:", (e as Error)?.message);
  }
}
