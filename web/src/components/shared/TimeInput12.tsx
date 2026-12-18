"use client";
import { parseTime24, toTime24, type Time12 } from "@/lib/time12";

// A time entry that is always 12-hour with AM / PM (hour, minute and AM/PM boxes), whatever the browser's own clock setting is:
// the native <input type="time"> follows that setting and cannot be forced. It reads and writes the same 24-hour "HH:MM" text as
// before ("" when nothing is chosen), so nothing stored or sent to the server changes.
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);

export function TimeInput12({ value, onChange, label, disabled, className }: {
  value: string; onChange: (v24: string) => void; label: string; disabled?: boolean; className?: string;
}) {
  const t = parseTime24(value);
  // every 5 minutes, plus the stored minute when it is not one of them (for example 10:07)
  const minutes = Array.from(new Set([...Array.from({ length: 12 }, (_, i) => i * 5), ...(t ? [t.minute] : [])])).sort((a, b) => a - b);
  const set = (patch: Partial<Time12>) => onChange(toTime24({ hour: t?.hour ?? 12, minute: t?.minute ?? 0, pm: t?.pm ?? false, ...patch }));
  const sel = `px-1.5 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-gray-300 ${className ?? ""}`;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap" role="group" aria-label={label}>
      <select aria-label={`${label} hour`} className={`${sel} min-w-[3.25rem]`} disabled={disabled} value={t ? t.hour : ""} onChange={e => e.target.value ? set({ hour: Number(e.target.value) }) : onChange("")}>
        <option value="">--</option>
        {HOURS.map(h => <option key={h} value={h}>{h}</option>)}
      </select>
      <span className="text-gray-400">:</span>
      <select aria-label={`${label} minute`} className={`${sel} min-w-[3.25rem]`} disabled={disabled} value={t ? t.minute : ""} onChange={e => e.target.value !== "" && set({ minute: Number(e.target.value) })}>
        {!t && <option value="">--</option>}
        {minutes.map(m => <option key={m} value={m}>{String(m).padStart(2, "0")}</option>)}
      </select>
      <select aria-label={`${label} AM or PM`} className={`${sel} min-w-[3.75rem]`} disabled={disabled} value={t ? (t.pm ? "PM" : "AM") : ""} onChange={e => e.target.value && set({ pm: e.target.value === "PM" })}>
        {!t && <option value="">--</option>}
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </span>
  );
}
