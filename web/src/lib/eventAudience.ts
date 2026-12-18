// Who sees an event (school_events.audience_type):
//   all      every parent (no rows in event_audience)
//   classes  only parents whose child is in one of the event_audience class-sections
//   staff    no parent at all: only the staff logins (super admin, accountants, teachers)
// Staff always see every event.
import pool from "./db";
import { runMigrations } from "./migrate";
import { RULES } from "@/config/school.config";
import { notifyAllParents, notifyStudents, type NotifItem } from "./notify";

export type AudienceEntry = { classId: string; section: string };
export type AudienceType = "all" | "classes" | "staff";
export const AUDIENCE_TYPES: readonly AudienceType[] = ["all", "classes", "staff"];
export const STAFF_ONLY_LABEL = "Teachers/Staff only";
type Client = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };

const NAVODAYA = RULES.navodayaClassId;

/** Turns what the form sent ("all", null, [] or a list of class-sections) into a clean list; [] means All. */
export function normalizeAudience(raw: unknown): AudienceEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: AudienceEntry[] = [];
  for (const a of raw as any[]) {
    const classId = String(a?.classId ?? "").trim();
    const section = String(a?.section ?? "").trim();
    if (!classId || !section) continue;
    const k = `${classId}|${section}`;
    if (!seen.has(k)) { seen.add(k); out.push({ classId, section }); }
  }
  return out;
}

/**
 * The audience type from what the form or app sent. Without a type (older app versions) it follows the class list:
 * classes when some were picked, otherwise `current` (when editing) or all. Returns an error text when it does not fit.
 */
export function readAudienceType(raw: unknown, audience: AudienceEntry[], current?: AudienceType): { type: AudienceType } | { error: string } {
  if (raw === undefined || raw === null || raw === "") {
    if (audience.length) return { type: "classes" };
    return { type: current === "staff" ? "staff" : "all" };
  }
  if (!(AUDIENCE_TYPES as readonly string[]).includes(String(raw))) return { error: "Visible to must be all, classes or staff." };
  const type = raw as AudienceType;
  if (type === "classes" && audience.length === 0) return { error: "Pick at least one class-section, or choose All." };
  return { type };
}

export async function saveAudience(client: Client, eventId: number | string, audience: AudienceEntry[]) {
  await client.query(`DELETE FROM event_audience WHERE event_id=$1`, [eventId]);
  for (const a of audience) {
    await client.query(`INSERT INTO event_audience (event_id, class_id, section) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [eventId, a.classId, a.section]);
  }
}

/** Adds `audience` (the class-sections) and `audienceType` (all / classes / staff) to each event row. */
export async function withAudience<T extends { id: number | string }>(events: T[]): Promise<(T & { audience: AudienceEntry[]; audienceType: AudienceType })[]> {
  await runMigrations();
  const types = new Map(((await pool.query(`SELECT id, audience_type FROM school_events`)).rows as any[]).map(r => [String(r.id), String(r.audience_type || "all") as AudienceType]));
  const rows = (await pool.query(`SELECT event_id, class_id, section FROM event_audience ORDER BY class_id, section`)).rows as any[];
  const by = new Map<string, AudienceEntry[]>();
  for (const r of rows) {
    const k = String(r.event_id);
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push({ classId: String(r.class_id), section: String(r.section) });
  }
  return events.map(e => {
    const audience = by.get(String(e.id)) ?? [];
    const t = types.get(String(e.id)) ?? "all";
    return { ...e, audience, audienceType: t === "staff" ? "staff" : audience.length ? "classes" : "all" };
  });
}

type Child = { class?: unknown; section?: unknown; has_navodaya?: unknown };

function childMatches(a: AudienceEntry, c: Child) {
  if (a.classId === NAVODAYA) return !!Number(c.has_navodaya ?? 0) || String(c.class) === NAVODAYA;
  return String(c.class) === a.classId && String(c.section) === a.section;
}

/** Keeps the events this parent may see: "All" events, plus those for one of their children's class-sections (never staff-only ones). */
export function visibleToChildren<T extends { audience: AudienceEntry[]; audienceType?: AudienceType }>(events: T[], children: Child[]): T[] {
  return events.filter(e => e.audienceType !== "staff" && (e.audience.length === 0 || e.audience.some(a => children.some(c => childMatches(a, c)))));
}

/** Tells the parents an event is for: everyone for "All", only the selected classes' parents, nobody for staff-only. */
export async function notifyEventAudience(type: AudienceType, audience: AudienceEntry[], n: Omit<NotifItem, "studentId">) {
  if (type === "staff") return;
  if (audience.length === 0) { await notifyAllParents(n); return; }
  try {
    const kids = (await pool.query(`SELECT id, class, section, has_navodaya FROM students WHERE is_active = true`)).rows as any[];
    const ids = kids.filter(k => audience.some(a => childMatches(a, k))).map(k => Number(k.id));
    if (ids.length) await notifyStudents(ids.map(studentId => ({ ...n, studentId })));
  } catch (e) {
    console.error("[notify] event audience failed:", (e as Error)?.message);
  }
}
