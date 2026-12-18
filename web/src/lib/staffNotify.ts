import pool from "./db";
import { runMigrations } from "./migrate";
import { sendPushToPhones } from "./push";
import type { Session } from "./auth";
import { staffAttLabel } from "./staffAttendance";
import { isHalfDaySession, leaveSessionLabel } from "./leaveSession";

// Notifications for the people who work at the school: the super admin, the accountants and the teachers.
// (Parents have their own, see notify.ts.) A notification is stored once per audience in `staff_notifications`, shown in the
// bell of the app and the website, and sent as a push message to the phones that audience registered.
// Calling this from a route can never break that route: every error is swallowed here (the action is already saved).

/** Who a notification is for. */
export type Audience =
  | "superadmin"
  | "accountants"                 // every accountant
  | `accountant:${number}`        // one accountant (staff row id)
  | "teachers"                    // every teacher
  | `teacher:${number}`           // one teacher (teacher row id)
  | "office";                     // the old shared audience: super admin and accountants (expense reminders)

export type StaffNotifType = "fee" | "expense" | "finance-edit" | "leave" | "enquiry" | "event" | "message" | "attendance" | "reminder";

export interface StaffNotif {
  audience: Audience[];
  type: StaffNotifType;
  title: string;
  body: string;
  /** the screen the app opens when the notification is tapped, e.g. "Leaves", "Events", "Finance" */
  link?: string;
  /** who did it: that person is never told about his own action */
  actor?: Pick<Session, "role" | "sub" | "staffDbId" | "teacherDbId"> | null;
  /** a repeat of the same key within 10 minutes replaces the earlier one */
  key?: string;
}

// The device_tokens key of every push audience (the phone registers under the key of the person who is logged in).
export const PUSH_KEY = {
  superadmin: "staff:superadmin",
  accountant: (id: number | string) => `staff:accountant:${id}`,
  teacher: (id: number | string) => `staff:teacher:${id}`,
  office: "staff:office",
} as const;

/** The device_tokens key a staff login's phones are stored under (super admin, accountant or teacher). */
export function staffPushKey(s: Session | null | undefined): string {
  return s?.role === "teacher" ? PUSH_KEY.teacher(s.teacherDbId ?? 0) : s?.role === "accountant" ? PUSH_KEY.accountant(s.staffDbId ?? 0) : PUSH_KEY.superadmin;
}

/** The audience a logged-in person reads, e.g. a teacher reads "teachers" and "teacher:<his id>". */
export function audiencesOf(s: Pick<Session, "role" | "staffDbId" | "teacherDbId">): string[] {
  if (s.role === "superadmin") return ["superadmin", "office"];
  if (s.role === "accountant") return ["accountants", "office", `accountant:${s.staffDbId ?? 0}`];
  if (s.role === "teacher") return ["teachers", `teacher:${s.teacherDbId ?? 0}`];
  return [];
}

/** The push keys behind one audience (a teacher / accountant row, or a whole role). */
async function pushKeysOf(a: Audience): Promise<string[]> {
  if (a === "superadmin") return [PUSH_KEY.superadmin];
  if (a === "office") return [PUSH_KEY.superadmin, PUSH_KEY.office];
  if (a === "accountants") {
    const r = (await pool.query(`SELECT id FROM staff WHERE role='Accountant'`)).rows as { id: number }[];
    return [...r.map(x => PUSH_KEY.accountant(x.id)), PUSH_KEY.office];   // old phones still registered under the shared key
  }
  if (a === "teachers") {
    const r = (await pool.query(`SELECT id FROM teachers`)).rows as { id: number }[];
    return r.map(x => PUSH_KEY.teacher(x.id));
  }
  if (a.startsWith("accountant:")) return [PUSH_KEY.accountant(a.slice(11))];
  if (a.startsWith("teacher:")) return [PUSH_KEY.teacher(a.slice(8))];
  return [];
}

/** Every phone of the office (super admin + all accountants): expense reminders go to all of them. */
export async function officePushKeys(): Promise<string[]> {
  return [...new Set([...(await pushKeysOf("office")), ...(await pushKeysOf("accountants"))])];
}

/** Is [audience] the person who did the action? (so he is not told about it) */
function isActor(a: Audience, actor: StaffNotif["actor"]): boolean {
  if (!actor) return false;
  if (actor.role === "superadmin") return a === "superadmin";
  if (actor.role === "accountant") return a === `accountant:${actor.staffDbId}`;
  if (actor.role === "teacher") return a === `teacher:${actor.teacherDbId}`;
  return false;
}

/**
 * Store and push one notification for each audience. Whole-role audiences stay one row (everybody of that role reads it);
 * the push goes to every device of the role, except the actor's own phone when the actor belongs to that role.
 */
export async function notifyStaff(n: StaffNotif): Promise<void> {
  try {
    await runMigrations();
    const now = new Date().toISOString();
    for (const a of n.audience) {
      if (isActor(a, n.actor)) continue;
      // an action of one accountant must not be sent to the "accountants" audience as if it were for the others
      if (n.actor?.role === "accountant" && a === "accountants") continue;
      if (n.actor?.role === "teacher" && a === "teachers") continue;
      if (n.key) await pool.query(`DELETE FROM staff_notifications WHERE audience=$1 AND dedupe_key=$2 AND created_at > $3`, [a, n.key, new Date(Date.now() - 10 * 60_000).toISOString()]);
      const ins = await pool.query(
        `INSERT INTO staff_notifications (reminder_id, fire_date, title, body, is_read, created_at, audience, type, link, actor, dedupe_key)
         VALUES (NULL,$1,$2,$3,0,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [now.slice(0, 10), n.title, n.body, now, a, n.type, n.link ?? null, n.actor ? String(n.actor.sub) : null, n.key ?? null]);
      const keys = await pushKeysOf(a);
      void sendPushToPhones(keys, { title: n.title, body: n.body, data: { type: n.type, link: n.link ?? "", notificationId: String(ins.rows[0]?.id ?? "") } });
    }
  } catch (e) {
    console.error("[staff-notify] failed:", (e as Error)?.message);
  }
}

/** The caller's notifications, newest first, and how many are unread. */
export async function listFor(s: Pick<Session, "role" | "staffDbId" | "teacherDbId">) {
  await runMigrations();
  const aud = audiencesOf(s);
  if (aud.length === 0) return { notifications: [], unread: 0 };
  const ph = aud.map((_, i) => `$${i + 1}`).join(",");
  const rows = (await pool.query(
    `SELECT id, reminder_id, fire_date, title, body, is_read, created_at, type, link FROM staff_notifications WHERE audience IN (${ph}) ORDER BY id DESC LIMIT 50`, aud)).rows;
  const unread = Number((await pool.query(`SELECT COUNT(*) AS n FROM staff_notifications WHERE is_read = 0 AND audience IN (${ph})`, aud)).rows[0]?.n ?? 0);
  return { notifications: rows, unread };
}

/** Mark all (or one) of the caller's notifications read. */
export async function markReadFor(s: Pick<Session, "role" | "staffDbId" | "teacherDbId">, id?: number) {
  await runMigrations();
  const aud = audiencesOf(s);
  if (aud.length === 0) return;
  const ph = aud.map((_, i) => `$${i + 1}`).join(",");
  if (id) await pool.query(`UPDATE staff_notifications SET is_read = 1 WHERE id = $${aud.length + 1} AND audience IN (${ph})`, [...aud, id]);
  else await pool.query(`UPDATE staff_notifications SET is_read = 1 WHERE is_read = 0 AND audience IN (${ph})`, aud);
}

// ── ready-made notifications used by the routes ─────────────────────────────────────────────────────────────────────

type Actor = StaffNotif["actor"];
const inr = (n: number) => `Rs ${Number(n || 0).toLocaleString("en-IN")}`;

/** A leave was applied for: the super admin always; for a student also that class's teacher(s). */
export async function notifyLeaveApplied(l: { type: string; applicantId: number; name: string; from: string; to: string; classId?: string; section?: string; session?: string | null }, actor: Actor) {
  try {
    // a student's leave is for that class's teacher(s) only; a teacher's or staff member's leave is for the super admin
    const audience: Audience[] = l.type === "Student" ? [] : ["superadmin"];
    if (l.type === "Student" && l.classId && l.section) {
      const t = (await pool.query(`SELECT teacher_id FROM class_teacher WHERE class_id=$1 AND section=$2`, [l.classId, l.section])).rows as { teacher_id: number }[];
      for (const x of t) audience.push(`teacher:${x.teacher_id}`);
    }
    if (audience.length === 0) return;
    const when = (l.from === l.to ? l.from : `${l.from} to ${l.to}`) + (isHalfDaySession(l.session) ? ` (${leaveSessionLabel(l.session)})` : "");
    await notifyStaff({ audience, type: "leave", title: `Leave request: ${l.name}`, body: `${l.type} leave for ${when} is waiting for a decision.`, link: "Leaves", actor, key: `leave-new-${l.type}-${l.applicantId}-${l.from}` });
  } catch (e) { console.error("[staff-notify] failed:", (e as Error)?.message); }
}

/** A leave was approved or rejected: the teacher or the accountant who applied is told. */
export async function notifyLeaveDecided(l: { type: string; applicantId: number; from: string; status: string; remarks?: string | null }, actor: Actor) {
  try {
    let audience: Audience | null = null;
    if (l.type === "Teacher") audience = `teacher:${l.applicantId}`;
    else if (l.type === "Staff") {
      const s = (await pool.query(`SELECT role FROM staff WHERE id=$1`, [l.applicantId])).rows[0] as { role?: string } | undefined;
      if (String(s?.role).toLowerCase() === "accountant") audience = `accountant:${l.applicantId}`;
    }
    if (!audience) return;
    const word = l.status.toLowerCase();
    await notifyStaff({ audience: [audience], type: "leave", title: `Leave ${word}`, body: `Your leave request for ${l.from} was ${word}.${l.remarks ? " Remark: " + l.remarks : ""}`, link: "Leaves", actor, key: `leave-dec-${l.type}-${l.applicantId}-${l.from}-${l.status}` });
  } catch (e) { console.error("[staff-notify] failed:", (e as Error)?.message); }
}

/** An accountant collected a fee payment. */
export const notifyFeeCollected = (a: { student: string; amount: number; receipt?: string }, actor: Actor) =>
  notifyStaff({ audience: ["superadmin"], type: "fee", title: "Fee payment collected", body: `${inr(a.amount)} from ${a.student}${a.receipt ? " (receipt " + a.receipt + ")" : ""}.`, link: "Finance", actor });

/** An expense was added: the super admin hears about an accountant's, the accountants about the super admin's. */
export const notifyExpenseAdded = (a: { description: string; amount: number }, actor: Actor) =>
  notifyStaff({ audience: actor?.role === "superadmin" ? ["accountants"] : ["superadmin"], type: "expense", title: actor?.role === "superadmin" ? "Super Admin added an expense" : "Expense added", body: `${a.description || "Expense"} - ${inr(a.amount)}.`, link: "Finance", actor });

/** An accountant changed financial details (expense edit/delete, collection edit, a student's fee). */
export const notifyFinanceEdited = (what: string, actor: Actor) =>
  actor?.role === "accountant" ? notifyStaff({ audience: ["superadmin"], type: "finance-edit", title: "Financial details changed", body: what, link: "Finance", actor }) : Promise.resolve();

/** A new admission enquiry came in (website) or was handled. */
export const notifyEnquiryNew = (name: string) =>
  notifyStaff({ audience: ["superadmin", "accountants"], type: "enquiry", title: "New admission enquiry", body: `${name} sent an enquiry.`, link: "Enquiries" });
export const notifyEnquiryDone = (name: string, actor: Actor) =>
  actor?.role === "accountant" ? notifyStaff({ audience: ["superadmin"], type: "enquiry", title: "Enquiry marked completed", body: `${name}'s enquiry was marked completed by ${actor.sub ? "the accountant" : "an accountant"}.`, link: "Enquiries", actor }) : Promise.resolve();

/** An event or calendar entry was added or changed. */
export const notifyEventChanged = (title: string, date: string, verb: string, actor: Actor) =>
  notifyStaff({ audience: ["superadmin", "accountants", "teachers"], type: "event", title: `Event ${verb}`, body: `${title}${date ? " on " + date : ""}.`, link: "Events", actor });

/** A parent replied to a teacher's message (the teacher is found by the name saved on the message). */
export async function notifyParentReply(messageId: number | string, student: string) {
  try {
    const m = (await pool.query(`SELECT teacher_name, subject FROM parent_messages WHERE id=$1`, [messageId])).rows[0] as { teacher_name?: string; subject?: string } | undefined;
    if (!m?.teacher_name) return;
    const t = (await pool.query(`SELECT id FROM teachers WHERE name=$1`, [m.teacher_name])).rows[0] as { id: number } | undefined;
    if (!t) return;
    await notifyStaff({ audience: [`teacher:${t.id}`], type: "message", title: `Reply from the parent of ${student}`, body: String(m.subject || "Message"), link: "Messages", key: `reply-${messageId}` });
  } catch (e) { console.error("[staff-notify] failed:", (e as Error)?.message); }
}

/** A parent wrote to the class teacher(s) of the child's class and section. */
export async function notifyParentMessage(classId: string, section: string, student: string, subject: string) {
  try {
    const t = (await pool.query(`SELECT teacher_id FROM class_teacher WHERE class_id=$1 AND section=$2`, [classId, section])).rows as { teacher_id: number }[];
    if (t.length === 0) return;
    await notifyStaff({ audience: t.map(x => `teacher:${x.teacher_id}` as Audience), type: "message", title: `Message from the parent of ${student}`, body: subject, link: "Messages", key: `pmsg-${classId}-${section}-${student}-${subject}` });
  } catch (e) { console.error("[staff-notify] failed:", (e as Error)?.message); }
}

/** The office marked or changed a teacher's / staff member's own attendance. */
export const notifyAttendanceMarked = (who: { kind: "teacher" | "accountant"; id: number }, date: string, status: string, actor: Actor) =>
  notifyStaff({ audience: [who.kind === "teacher" ? `teacher:${who.id}` : `accountant:${who.id}`], type: "attendance", title: "Your attendance was marked", body: `${date}: ${staffAttLabel(status)}.`, link: "My Attendance", actor, key: `att-${who.kind}-${who.id}-${date}` });
