"use client";
import { useState } from "react";
import { useSchoolData } from "@/context/SuperAdminDataContext";

type AcademicTab = "marks" | "attendance";

function gradeFor(pct: number) {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C";
  return "D";
}

export function ParentAcademics() {
  const { students, examMarks, attendanceRecords, loading } = useSchoolData();
  const [academicTab, setAcademicTab] = useState<AcademicTab>("marks");

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading academics…</div>;
  }

  const student = students[0];
  if (!student) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Student record not found.</div>;
  }

  const studentExamMarks = examMarks.filter(m => m.studentId === student.id);

  let presentCount = 0, absentCount = 0;
  attendanceRecords.forEach(record => {
    const entry = record.entries.find(e => e.studentId === student.id);
    if (entry) {
      if (entry.status === "Present") presentCount++;
      else if (entry.status === "Absent") absentCount++;
    }
  });
  const totalDays = presentCount + absentCount;
  const attendancePct = totalDays > 0 ? ((presentCount / totalDays) * 100).toFixed(1) : "0";

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-100 p-2 flex gap-2">
        <button
          onClick={() => setAcademicTab("marks")}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${academicTab === "marks" ? "bg-teal-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}
        >
          Marks
        </button>
        <button
          onClick={() => setAcademicTab("attendance")}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${academicTab === "attendance" ? "bg-teal-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}
        >
          Attendance
        </button>
      </div>

      {academicTab === "marks" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h3 className="font-black text-gray-800 mb-4">Exam Marks</h3>
          {studentExamMarks.length === 0 ? (
            <p className="text-gray-500 text-sm">No exam marks available yet.</p>
          ) : (
            <div className="space-y-6">
              {studentExamMarks.map(exam => {
                const subjects = exam.subjects || exam.subjectMarks || [];
                const numericSubjects = subjects.filter(s => !s.isGradeSubject);
                const totalObtained = numericSubjects.reduce((sum, s) => sum + s.obtainedMarks, 0);
                const totalMax = numericSubjects.reduce((sum, s) => sum + s.maxMarks, 0);
                const percentage = totalMax > 0 ? ((totalObtained / totalMax) * 100).toFixed(2) : "0";
                const grade = gradeFor(parseFloat(percentage));

                return (
                  <div key={exam.id} className="border border-gray-200 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h4 className="font-black text-gray-800">{exam.examType}</h4>
                        <p className="text-xs text-gray-500">{exam.academicYear}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-black text-teal-600">{percentage}%</p>
                        <p className="text-sm text-gray-600">Grade: {grade}</p>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[420px]">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="text-left text-xs font-semibold text-gray-600 pb-2 whitespace-nowrap">Subject</th>
                            <th className="text-right text-xs font-semibold text-gray-600 pb-2 whitespace-nowrap">Obtained</th>
                            <th className="text-right text-xs font-semibold text-gray-600 pb-2 whitespace-nowrap">Max</th>
                            <th className="text-right text-xs font-semibold text-gray-600 pb-2 whitespace-nowrap">Grade</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {subjects.map((subject, idx) => {
                            const subPct = subject.maxMarks > 0 ? (subject.obtainedMarks / subject.maxMarks) * 100 : 0;
                            const subGrade = subject.isGradeSubject ? (subject.grade || "—") : subject.absent ? "—" : gradeFor(subPct);
                            return (
                              <tr key={idx}>
                                <td className="py-2 text-sm text-gray-700">{subject.subject}</td>
                                <td className="py-2 text-sm text-right text-gray-800 font-semibold">{subject.isGradeSubject ? "—" : subject.absent ? "Ab" : subject.obtainedMarks}</td>
                                <td className="py-2 text-sm text-right text-gray-600">{subject.isGradeSubject ? "—" : subject.maxMarks}</td>
                                <td className="py-2 text-sm text-right font-semibold text-teal-600">{subGrade}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="border-t-2 border-gray-300">
                          <tr>
                            <td className="pt-2 text-sm font-black text-gray-800">TOTAL</td>
                            <td className="pt-2 text-sm text-right font-black text-gray-800">{totalObtained}</td>
                            <td className="pt-2 text-sm text-right font-semibold text-gray-600">{totalMax}</td>
                            <td className="pt-2 text-sm text-right font-black text-teal-600">{grade}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {academicTab === "attendance" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h3 className="font-black text-gray-800 mb-4">Attendance Record</h3>
          <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6">
            <div className="min-w-0 text-center p-3 sm:p-4 bg-emerald-50 rounded-xl">
              <p className="text-2xl sm:text-3xl font-black text-emerald-600 break-words">{attendancePct}%</p>
              <p className="text-sm text-gray-600">Overall</p>
            </div>
            <div className="min-w-0 text-center p-3 sm:p-4 bg-blue-50 rounded-xl">
              <p className="text-2xl sm:text-3xl font-black text-blue-600 break-words">{presentCount}</p>
              <p className="text-sm text-gray-600">Present</p>
            </div>
            <div className="min-w-0 text-center p-3 sm:p-4 bg-rose-50 rounded-xl">
              <p className="text-2xl sm:text-3xl font-black text-rose-600 break-words">{absentCount}</p>
              <p className="text-sm text-gray-600">Absent</p>
            </div>
          </div>
          <div className="border-t border-gray-200 pt-4">
            <h4 className="font-semibold text-gray-700 mb-3">Recent Attendance</h4>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {attendanceRecords.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-4">No attendance records yet.</p>
              )}
              {attendanceRecords.slice(-10).reverse().map((record, idx) => {
                const entry = record.entries.find(e => e.studentId === student.id);
                if (!entry) return null;
                return (
                  <div key={idx} className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded-lg">
                    <span className="text-sm text-gray-700">{record.date}</span>
                    <span
                      className={`text-xs px-3 py-1 rounded-full font-semibold ${
                        entry.status === "Present"
                          ? "bg-emerald-100 text-emerald-700"
                          : entry.status === "Absent"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
