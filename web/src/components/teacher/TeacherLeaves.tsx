"use client";
import { useState, useMemo } from "react";
import { CheckCircle, XCircle, Clock } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { ApplyLeaveForm } from "@/components/shared/ApplyLeaveForm";
import { LeaveSessionTag } from "@/components/shared/LeaveSessionPicker";

const STATUS_CONFIG: Record<string, { color: string; bg: string; icon: React.ElementType; label: string }> = {
  Pending: { color: "text-amber-700", bg: "bg-amber-50 border-amber-200", icon: Clock, label: "Pending" },
  Approved: { color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200", icon: CheckCircle, label: "Approved" },
  Rejected: { color: "text-red-700", bg: "bg-red-50 border-red-200", icon: XCircle, label: "Rejected" },
};

type LeaveTab = "apply" | "students";

function StudentLeaveRequestsTab({ teacherId, teacherName }: { teacherId: number; teacherName: string }) {
  const { teachers, students, leaveApplications, updateLeaveStatus } = useSchoolData();
  const confirm = useConfirm();

  const homeroom = useMemo(
    () => teachers.find(t => t.id === teacherId)?.classTeacherFor ?? [],
    [teachers, teacherId]
  );

  const studentRequests = useMemo(() => leaveApplications.filter(la => {
    if (la.applicantType !== "Student") return false;
    const student = students.find(s => s.id === la.applicantId);
    if (!student) return false;
    return homeroom.some(c => c.classId === student.class && c.section === student.section);
  }).sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()), [leaveApplications, students, homeroom]);

  const handleAction = async (id: number, action: "Approved" | "Rejected") => {
    if (!(await confirm(`${action === "Approved" ? "Approve" : "Reject"} this leave application?`))) return;
    await updateLeaveStatus(id, action, teacherName, `${action} by ${teacherName}`);
  };

  if (homeroom.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400">
        You are not assigned as class teacher for any class, so there are no student leave requests to review here.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {studentRequests.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400">No leave requests from students</div>
      ) : studentRequests.map(la => {
        const cfg = STATUS_CONFIG[la.status] || STATUS_CONFIG.Pending;
        const Icon = cfg.icon;
        return (
          <div key={la.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-4 flex items-start justify-between gap-3 flex-wrap">
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="font-black text-gray-800">{la.applicantName}</span>
                  {la.classSection && <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">Class {la.classSection}</span>}
                </div>
                <p className="text-sm text-gray-600 mb-1">{la.reason}</p>
                <p className="text-xs text-gray-400 flex items-center gap-1.5 flex-wrap">{la.fromDate}{la.toDate && la.toDate !== la.fromDate ? ` to ${la.toDate}` : ""} <LeaveSessionTag session={la.leaveSession} /> · Applied: {la.appliedAt?.split("T")[0]}</p>
              </div>
              <div className="flex items-center gap-2">
                <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${cfg.bg} ${cfg.color}`}><Icon className="w-3.5 h-3.5" />{cfg.label}</div>
                {la.status === "Pending" && (
                  <>
                    <button onClick={() => handleAction(la.id, "Approved")} className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700"><CheckCircle className="w-3.5 h-3.5" />Approve</button>
                    <button onClick={() => handleAction(la.id, "Rejected")} className="flex items-center gap-1 px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700"><XCircle className="w-3.5 h-3.5" />Reject</button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TeacherLeaves({ teacherId, teacherName }: { teacherId: number; teacherName: string }) {
  const [tab, setTab] = useState<LeaveTab>("apply");
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-1.5 flex gap-1">
        {[{ id: "apply", label: "Apply Leave" }, { id: "students", label: "Leave Requests from Students" }].map(t => (
          <button key={t.id} onClick={() => setTab(t.id as LeaveTab)}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-colors ${tab === t.id ? "bg-[#0f1e3d] text-white" : "text-gray-500 hover:bg-gray-50"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "apply" && <ApplyLeaveForm applicantType="Teacher" applicantId={teacherId} applicantName={teacherName} />}
      {tab === "students" && <StudentLeaveRequestsTab teacherId={teacherId} teacherName={teacherName} />}
    </div>
  );
}
