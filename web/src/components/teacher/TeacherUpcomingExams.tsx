"use client";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle } from "lucide-react";
import { UpcomingExamsList, type UpcomingExam } from "@/components/shared/UpcomingExamsList";

// Exams of the teacher's classes that are not over yet, the soonest first. With exams for more than one class, a Class
// dropdown narrows the list to one class.
export function TeacherUpcomingExams() {
  const [exams, setExams] = useState<UpcomingExam[] | null>(null);
  const [error, setError] = useState("");
  const [cls, setCls] = useState("all");

  useEffect(() => {
    fetch("/api/teacher/upcoming-exams", { cache: "no-store" })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Could not load the exams"); setExams(d.exams || []); })
      .catch(e => setError(e.message || "Could not load the exams"));
  }, []);

  // the classes that have an upcoming exam, in the order they first come up
  const classes = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of exams ?? []) if (!seen.has(e.classId)) seen.set(e.classId, e.className);
    return [...seen.entries()];
  }, [exams]);
  const shown = (exams ?? []).filter(e => cls === "all" || e.classId === cls);

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <h2 className="text-lg font-black text-gray-800">Upcoming Exams</h2>
        {classes.length > 1 && (
          <div>
            <label htmlFor="upcoming-exam-class" className="block text-xs font-semibold text-gray-500 mb-1">Class</label>
            <select id="upcoming-exam-class" value={cls} onChange={e => setCls(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-cyan-400">
              <option value="all">All my classes ({exams?.length ?? 0})</option>
              {classes.map(([id, name]) => <option key={id} value={id}>{name} ({(exams ?? []).filter(e => e.classId === id).length})</option>)}
            </select>
          </div>
        )}
      </div>
      {error ? <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"><AlertCircle className="w-4 h-4" />{error}</p>
        : exams === null ? <p className="text-center text-sm text-gray-400 py-10">Loading exams…</p>
        : <UpcomingExamsList exams={shown} showClass={classes.length > 1 || cls === "all"} />}
    </div>
  );
}
