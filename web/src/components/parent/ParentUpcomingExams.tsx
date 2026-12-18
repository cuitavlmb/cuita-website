"use client";
import { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { UpcomingExamsList, type UpcomingExam } from "@/components/shared/UpcomingExamsList";

// The child's exams that are not over yet (from the school office's exam timetables), the soonest first.
export function ParentUpcomingExams() {
  const { students } = useSchoolData();
  const student = students[0];
  const [exams, setExams] = useState<UpcomingExam[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!student) return;
    setExams(null); setError("");
    fetch(`/api/parent/upcoming-exams?studentId=${student.id}`, { cache: "no-store" })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Could not load the exams"); setExams(d.exams || []); })
      .catch(e => setError(e.message || "Could not load the exams"));
  }, [student]);

  return (
    <div className="space-y-4 max-w-4xl">
      <h2 className="text-lg font-black text-gray-800">Upcoming Exams</h2>
      {error ? <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"><AlertCircle className="w-4 h-4" />{error}</p>
        : exams === null ? <p className="text-center text-sm text-gray-400 py-10">Loading exams…</p>
        : <UpcomingExamsList exams={exams} />}
    </div>
  );
}
