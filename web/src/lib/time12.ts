// Times are stored as 24-hour text ("14:30", "14:30:00") so sorting, the database and the reminder timer stay simple. Everything a
// person SEES or TYPES is 12-hour with AM / PM; these helpers are the one place that converts.

/** "14:30" / "14:30:00" -> "2:30 PM"; "09:05" -> "9:05 AM". Text already written with AM/PM is tidied; blank -> ""; anything else is returned as it is. */
export function formatTime12(t: string | null | undefined): string {
  const raw = (t ?? "").trim();
  if (!raw) return "";
  const ap = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp])\.?[Mm]\.?$/.exec(raw);
  if (ap) return `${Number(ap[1])}:${ap[2]} ${ap[3].toUpperCase()}M`;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(raw);
  if (!m) return raw;
  const h = Number(m[1]);
  if (h > 23 || Number(m[2]) > 59) return raw;
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h >= 12 ? "PM" : "AM"}`;
}

export interface Time12 { hour: number; minute: number; pm: boolean }

/** "14:30" -> { hour: 2, minute: 30, pm: true }; blank or invalid -> null. */
export function parseTime24(t: string | null | undefined): Time12 | null {
  const m = /^(\d{1,2}):(\d{2})/.exec((t ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]), minute = Number(m[2]);
  if (h > 23 || minute > 59) return null;
  return { hour: h % 12 === 0 ? 12 : h % 12, minute, pm: h >= 12 };
}

/** { hour: 2, minute: 30, pm: true } -> "14:30" (12 AM is 00:00, 12 PM is 12:00). */
export function toTime24({ hour, minute, pm }: Time12): string {
  const h = (hour % 12) + (pm ? 12 : 0);
  return `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
