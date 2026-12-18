"use client";
import { useState, useEffect, useCallback } from "react";
import { schoolDate } from "@/config/school.config";
import { NotebookPen, AlertCircle, User2 } from "lucide-react";
import { useSchoolData, Student } from "@/context/SuperAdminDataContext";
import { MediaPlayer, type MediaInfo } from "@/components/shared/MediaKit";

type HomeworkItem = { subject: string; content: string; image?: string | null; video?: MediaInfo | null; audio?: MediaInfo | null; assignedBy: string; updatedAt: string };

const fmtDateLabel = (d: string) => {
  const parts = d.split("-");
  if (parts.length !== 3) return d;
  const [y, m, day] = parts;
  const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${day} ${M[parseInt(m) - 1]} ${y}`;
};

export function ParentHomework() {
  const { students, currentUser, loading } = useSchoolData();
  const today = schoolDate();

  const [selectedDate, setSelectedDate] = useState(today);
  const [items, setItems] = useState<HomeworkItem[]>([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const student: Student | undefined = students[0];
  const phone = currentUser.parentPhone;

  const load = useCallback(async () => {
    if (!student || !phone) return;
    setFetching(true); setError(null);
    try {
      const res = await fetch(`/api/parent/homework?phone=${encodeURIComponent(phone)}&studentId=${student.id}&date=${selectedDate}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load homework");
      setItems(data.homework || []);
    } catch (e: any) {
      setError(e.message || "Failed to load homework");
      setItems([]);
    } finally {
      setFetching(false);
    }
  }, [student, phone, selectedDate]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading homework…</div>;
  }
  if (!student) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Student record not found.</div>;
  }

  const isToday = selectedDate === today;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center"><NotebookPen className="w-5 h-5 text-emerald-600" /></div>
          <div>
            <h2 className="text-lg font-black text-gray-800">Home Work</h2>
            <p className="text-xs text-gray-400">{student.name} · {student.class}-{student.section}</p>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Date</label>
          <input type="date" value={selectedDate} max={today} onChange={e => setSelectedDate(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400" />
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {fetching ? (
        <div className="flex items-center justify-center py-16 text-gray-400 text-sm">Loading…</div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-3">
            <AlertCircle className="w-7 h-7 text-gray-300" />
          </div>
          <p className="font-semibold text-gray-600">No homework assigned{isToday ? " for today" : ""}</p>
          <p className="text-xs text-gray-400 mt-1">{fmtDateLabel(selectedDate)}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-gray-400">{fmtDateLabel(selectedDate)} · {items.length} subject{items.length > 1 ? "s" : ""}</p>
          {items.map(h => (
            <div key={h.subject} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-black text-gray-800">{h.subject}</h3>
                {h.assignedBy && <span className="text-xs text-gray-400 flex items-center gap-1"><User2 className="w-3 h-3" /> {h.assignedBy}</span>}
              </div>
              <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{h.content}</p>
              {h.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <a href={h.image} target="_blank" rel="noreferrer"><img src={h.image} alt={`${h.subject} homework`} className="mt-3 max-h-72 rounded-lg border border-gray-200 object-contain" /></a>
              )}
              {h.image && <a href={h.image} download className="mt-1 inline-block text-xs font-semibold text-emerald-700 hover:underline">Download photo</a>}
              {(h.video || h.audio) && (
                <div className="mt-3 grid md:grid-cols-2 gap-3">
                  {h.video && <MediaPlayer media={h.video} />}
                  {h.audio && <MediaPlayer media={h.audio} />}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
