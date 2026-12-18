"use client";
import { useEffect, useState } from "react";
import { AlertCircle, CalendarDays } from "lucide-react";
import { staffAttShort, staffAttLabel } from "@/lib/staffAttendance";

// absent = FA + HA / 2 days; fullAbsent = FA days, halfAbsent = HA days
interface Summary { present: number; absent: number; fullAbsent?: number; halfAbsent?: number; marked: number; percent: number | null; label?: string }
interface Data {
  today: { date: string; status: string | null };
  month: Summary; overall: Summary;
  days: { date: string; status: string }[];
}

// P green, FA (full day absent) red, HA (half day absent) amber
const tone = (s: string | null) => s === "Present" ? "emerald" : s === "Absent" ? "red" : s === "Half Day Absent" ? "amber" : "gray";
const PILL: Record<string, string> = { emerald: "bg-emerald-100 text-emerald-700", red: "bg-red-100 text-red-700", amber: "bg-amber-100 text-amber-700", gray: "bg-gray-100 text-gray-600" };
const BOX: Record<string, string> = { emerald: "bg-emerald-50 border-emerald-200 text-emerald-700", red: "bg-red-50 border-red-200 text-red-700", amber: "bg-amber-50 border-amber-200 text-amber-700", gray: "bg-gray-50 border-gray-200 text-gray-500" };

// The attendance the school office marked for this teacher: today's status, this month, overall, and every marked day.
export function TeacherMyAttendance() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/teacher/my-attendance", { cache: "no-store" })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Could not load your attendance"); setData(d); })
      .catch(e => setError(e.message || "Could not load your attendance"));
  }, []);

  if (error) return <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"><AlertCircle className="w-4 h-4" />{error}</p>;
  if (!data) return <p className="text-center text-sm text-gray-400 py-10">Loading your attendance…</p>;

  const st = data.today.status;
  const box = BOX[tone(st)];
  const pct = (v: number | null) => (v === null ? "—" : `${v}%`);
  const card = (title: string, s: Summary) => (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
      <p className="text-sm font-bold text-gray-800 mb-2">{title}</p>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center">
        {[["Present", s.present, "text-emerald-600", "bg-emerald-50"], ["FA", s.fullAbsent ?? s.absent, "text-red-600", "bg-red-50"], ["HA", s.halfAbsent ?? 0, "text-amber-600", "bg-amber-50"], ["Marked", s.marked, "text-blue-600", "bg-blue-50"], ["Attd %", pct(s.percent), (s.percent ?? 100) >= 75 ? "text-emerald-600" : "text-red-600", "bg-gray-50"]].map(([l, v, c, b]) => (
          <div key={l as string} className={`${b} rounded-lg p-2`}><p className="text-xs text-gray-400">{l as string}</p><p className={`text-lg font-black ${c}`}>{v as any}</p></div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4 max-w-3xl">
      <div><h2 className="text-lg font-black text-gray-800">My Attendance</h2><p className="text-xs text-gray-400">Marked by the school office. FA = full day absent, HA = half day absent.</p></div>
      <div className={`rounded-2xl border p-5 text-center ${box}`} data-testid="my-attendance-today">
        <p className="text-xs font-semibold opacity-80">Today · {data.today.date}</p>
        <p className="text-3xl font-black mt-1">{st ? (st === "Present" ? "Present" : staffAttShort(st) || st) : "Not marked yet"}</p>
        {st && st !== "Present" && <p className="text-sm font-semibold mt-0.5">{staffAttLabel(st)}</p>}
      </div>
      {card(`This month — ${data.month.label ?? ""}`, data.month)}
      {card("Overall", data.overall)}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 text-sm font-bold text-gray-700">Day by day</div>
        {data.days.length === 0 ? <p className="text-center text-sm text-gray-400 py-8">No attendance has been marked for you yet</p> : (
          <div className="divide-y divide-gray-50 max-h-96 overflow-y-auto">
            {data.days.map(d => (
              <div key={d.date} className="flex items-center gap-3 px-4 py-2"><CalendarDays className="w-3.5 h-3.5 text-gray-300" /><span className="text-sm text-gray-700 flex-1">{d.date}</span>
                <span title={staffAttLabel(d.status)} className={`px-2 py-0.5 rounded-md text-xs font-semibold ${PILL[tone(d.status)]}`}>{d.status === "Present" ? "Present" : staffAttShort(d.status) || d.status}</span></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
