"use client";
import { LEAVE_SESSION_OPTIONS, isHalfDaySession, leaveSessionLabel, type LeaveSession } from "@/lib/leaveSession";

// Full day leave / Half day leave (Session 1) / Half day leave (Session 2), used by the teacher, staff and parent apply forms.
export function LeaveSessionPicker({ value, onChange, accent = "blue" }: {
  value: LeaveSession; onChange: (s: LeaveSession) => void; accent?: "blue" | "teal";
}) {
  const on = accent === "teal" ? "bg-teal-50 border-teal-500 text-teal-800" : "bg-blue-50 border-blue-500 text-blue-800";
  return (
    <div role="radiogroup" aria-label="Leave type" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {LEAVE_SESSION_OPTIONS.map(o => (
        <label key={o.value} className={`flex items-center gap-2 px-3 py-2 border-2 rounded-lg text-sm font-semibold cursor-pointer ${value === o.value ? on : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
          <input type="radio" name="leave-session" value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** A small tag for leave lists: "Full day" or "Half day (Session 1)". */
export function LeaveSessionTag({ session }: { session?: string | null }) {
  const half = isHalfDaySession(session);
  return (
    <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-semibold ${half ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-600"}`}>
      {leaveSessionLabel(session)}
    </span>
  );
}
