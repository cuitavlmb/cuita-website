/**
 * Edit-history / audit timestamps, shown in the VIEWER'S browser time zone.
 *
 * Stamps arrive in three shapes:
 *  - "YYYY-MM-DD HH:MM:SS"        SQLite CURRENT_TIMESTAMP — UTC, no zone marker
 *  - "...Z" / "...+05:30"         an exact moment (browser `toISOString()`, newer app stamps)
 *  - "YYYY-MM-DDTHH:MM:SS[.fff]"  older phone-app stamps written in local (school) time, no zone
 * Reading the first as UTC fixes the 5h30m drift; the result is then formatted
 * without a fixed `timeZone`, so each browser shows its own local time.
 */
const SCHOOL_OFFSET = "+05:30";

export function parseServerTs(ts: unknown): Date | null {
  if (ts == null || ts === "") return null;
  if (ts instanceof Date) return isNaN(ts.getTime()) ? null : ts;
  const raw = String(ts).trim();
  let iso = raw;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(raw)) iso = raw.replace(" ", "T") + "Z";
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(raw)) iso = raw + SCHOOL_OFFSET;
  else if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) iso = raw + "T00:00:00" + SCHOOL_OFFSET;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}

/** e.g. "10 Nov 2026, 7:51 pm" in the browser's local time; "" when missing or unreadable. */
export function fmtLocalDateTime(ts: unknown): string {
  const d = parseServerTs(ts);
  if (!d) return "";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
}

/** Date part only, e.g. "10 Nov 2026", in the browser's local time. */
export function fmtLocalDate(ts: unknown): string {
  const d = parseServerTs(ts);
  if (!d) return "";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
