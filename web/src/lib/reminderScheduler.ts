import pool from "./db";
import { runMigrations } from "./migrate";
import { sendPushToPhones } from "./push";
import { officePushKeys } from "./staffNotify";
import { daysBetween, reminderWindowCovers, schoolDate, schoolMinutes } from "./salary";

// Expense reminder timer. The reminder's date is the due date: alerts start days_before days earlier and come once a day until then. Started once per app process by src/instrumentation.ts and checks every minute (REMINDER_TICK_MS
// shortens that in the tests). Each reminder alerts at most once per day: the insert into staff_notifications is unique per
// (reminder, day), so when two copies of the app run side by side only the copy whose insert really added a row sends the push.

/** Where the staff phones' push tokens live in device_tokens (parents use their phone number there). */
export const STAFF_PUSH_KEY = "staff:office";

const toMinutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

export interface DueReminder { id: number; title: string; body: string; remind_date: string; fire_date: string }

/** Unpaid reminders whose window has started and whose time has passed today (school/IST time), overdue ones included. */
export async function getDueReminders(now: Date = new Date()): Promise<DueReminder[]> {
  await runMigrations();
  const today = schoolDate(now);
  const minutes = schoolMinutes(now);
  const reminders = (await pool.query(`SELECT id, remind_date, amount, description, days_before, remind_time FROM expense_reminders WHERE status = 'Active' ORDER BY remind_date, id`)).rows as any[];
  const out: DueReminder[] = [];
  for (const r of reminders) {
    if (!reminderWindowCovers(r.remind_date, Number(r.days_before) || 0, today)) continue;
    if (toMinutes(String(r.remind_time)) > minutes) continue;       // not yet time today
    const left = daysBetween(today, r.remind_date);
    const when = left === 0 ? "due today" : left === 1 ? "due tomorrow" : left > 1 ? `due in ${left} days`
      : left === -1 ? "overdue by 1 day" : `overdue by ${-left} days`;
    out.push({
      id: Number(r.id), remind_date: r.remind_date, fire_date: today, title: "Expense reminder",
      body: `${r.description} - Rs ${Number(r.amount).toLocaleString("en-IN")} (${when}, ${r.remind_date})`,
    });
  }
  return out;
}

export async function runReminderTick(now: Date = new Date()): Promise<number> {
  const today = schoolDate(now);
  const due = await getDueReminders(now);
  let fired = 0;
  for (const r of due) {
    const { title, body } = r;
    const ins = await pool.query(
      `INSERT INTO staff_notifications (reminder_id, fire_date, title, body, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (reminder_id, fire_date) DO NOTHING`,
      [r.id, today, title, body, now.toISOString()]);
    if (ins.rowCount) {                                              // this copy added today's alert, so it sends the push
      fired++;
      await sendPushToPhones(await officePushKeys(), { title, body, data: { type: "expense-reminder", reminderId: String(r.id) } });
    }
  }
  return fired;
}

const g = globalThis as typeof globalThis & { _reminderTimer?: ReturnType<typeof setInterval> };

export function startReminderTimer() {
  if (g._reminderTimer) return;
  const every = Math.max(1000, Number(process.env.REMINDER_TICK_MS) || 60_000);
  const tick = () => { runReminderTick().catch(e => console.error("[reminders] tick failed:", (e as Error)?.message)); };
  g._reminderTimer = setInterval(tick, every);
  setTimeout(tick, 5000);                                            // a first check soon after start (catches a missed time)
}
