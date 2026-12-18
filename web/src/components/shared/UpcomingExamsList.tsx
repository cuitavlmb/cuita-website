"use client";
import { CalendarClock, BookOpenCheck } from "lucide-react";
import { formatTime12 } from "@/lib/time12";

// One card per upcoming exam (soonest first, as the server sends them): name, class, dates, Upcoming / Ongoing, and the
// subject-by-subject timetable. Used by the parent's and the teacher's "Upcoming Exams".
export interface UpcomingExam {
  id: number; examName: string; examMode: string; classId: string; className: string;
  startDate: string; endDate: string; status: "Upcoming" | "Ongoing"; daysToGo: number;
  entries: { subject: string; date: string; startTime: string; endTime: string; oralStartTime: string | null; oralEndTime: string | null;
    maxMarks: number | null; maxOral: number | null; maxWritten: number | null }[];
}

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const D = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const fmtExamDate = (d: string, withDay = false) => {
  const [y, m, day] = (d || "").split("-").map(Number);
  if (!y || !m || !day) return d;
  const wd = D[new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
  return `${withDay ? wd + ", " : ""}${String(day).padStart(2, "0")} ${M[m - 1]} ${y}`;
};
const when = (e: UpcomingExam) => e.status === "Ongoing" ? "Ongoing now" : e.daysToGo === 0 ? "Starts today" : e.daysToGo === 1 ? "Starts tomorrow" : `In ${e.daysToGo} days`;

export function UpcomingExamsList({ exams, showClass }: { exams: UpcomingExam[]; showClass?: boolean }) {
  if (exams.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center py-12" data-testid="upcoming-exams-empty">
        <CalendarClock className="w-10 h-10 text-gray-200 mb-2" />
        <p className="text-gray-500 font-semibold">No upcoming exams</p>
        <p className="text-xs text-gray-400 mt-1">Exams added by the school office will be shown here.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {exams.map(ex => {
        const oral = ex.examMode === "oral_written";
        return (
          <div key={ex.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden" data-testid="upcoming-exam">
            <div className="px-4 py-3 bg-gradient-to-r from-cyan-50 to-white border-b border-gray-100 flex items-center gap-3 flex-wrap">
              <BookOpenCheck className="w-5 h-5 text-cyan-600" />
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-800">{ex.examName}{showClass && <span className="ml-2 text-sm font-semibold text-gray-500">· {ex.className}</span>}</p>
                <p className="text-xs text-gray-500">{fmtExamDate(ex.startDate)}{ex.endDate !== ex.startDate ? ` – ${fmtExamDate(ex.endDate)}` : ""}</p>
              </div>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${ex.status === "Ongoing" ? "bg-amber-100 text-amber-800" : "bg-cyan-100 text-cyan-800"}`}>{when(ex)}</span>
            </div>
            {ex.entries.length === 0 ? <p className="text-sm text-gray-400 px-4 py-4">The subject timetable has not been added yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[480px]">
                  <thead><tr className="bg-gray-50 text-xs text-gray-400 uppercase">
                    <th className="text-left px-4 py-2 font-semibold">Date</th>
                    <th className="text-left px-3 py-2 font-semibold">Subject</th>
                    <th className="text-left px-3 py-2 font-semibold">Time</th>
                    {oral && <th className="text-left px-3 py-2 font-semibold">Oral Time</th>}
                    <th className="text-right px-4 py-2 font-semibold">Marks</th>
                  </tr></thead>
                  <tbody>
                    {ex.entries.map((s, i) => (
                      <tr key={i} className="border-t border-gray-50">
                        <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{fmtExamDate(s.date, true)}</td>
                        <td className="px-3 py-2 font-semibold text-gray-800">{s.subject}</td>
                        <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{formatTime12(s.startTime)} – {formatTime12(s.endTime)}</td>
                        {oral && <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{s.oralStartTime ? `${formatTime12(s.oralStartTime)} – ${formatTime12(s.oralEndTime)}` : "—"}</td>}
                        <td className="px-4 py-2 text-right text-gray-700 font-semibold">{s.maxMarks ? s.maxMarks : "Grade"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
