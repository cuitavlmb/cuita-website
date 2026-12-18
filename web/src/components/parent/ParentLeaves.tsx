"use client";
import { useState, useMemo } from "react";
import { CalendarOff, Send, Info, Clock, CheckCircle2, XCircle } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { LeaveSessionPicker, LeaveSessionTag } from "@/components/shared/LeaveSessionPicker";
import { LEAVE_SESSION_DEFAULT, leaveDays, type LeaveSession } from "@/lib/leaveSession";

export function ParentLeaves({ studentId, studentName, classSection, classTeacherName }: {
  studentId: number; studentName: string; classSection: string; classTeacherName?: string | null;
}) {
  const { leaveApplications, addLeave, deleteLeave } = useSchoolData();
  const confirm = useConfirm();
  const hasClassTeacher = !!classTeacherName;
  const [leaveDate, setLeaveDate] = useState("");
  const [reason, setReason] = useState("");
  const [session, setSession] = useState<LeaveSession>(LEAVE_SESSION_DEFAULT);
  const [sending, setSending] = useState(false);

  const myRequests = useMemo(() =>
    leaveApplications
      .filter(l => l.applicantType === "Student" && l.applicantId === studentId)
      .sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()),
    [leaveApplications, studentId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasClassTeacher || !leaveDate || !reason.trim()) return;
    setSending(true);
    try {
      await addLeave({
        applicantId: studentId, applicantType: "Student", applicantName: studentName,
        classSection, leaveType: "Casual Leave",
        fromDate: leaveDate, toDate: leaveDate, totalDays: leaveDays(leaveDate, leaveDate, session), leaveSession: session,
        reason: reason.trim(), status: "Pending",
      });
      setLeaveDate(""); setReason(""); setSession(LEAVE_SESSION_DEFAULT);
    } finally {
      setSending(false);
    }
  };

  const handleWithdraw = async (id: number) => {
    if (!(await confirm("Withdraw this leave application?"))) return;
    await deleteLeave(id);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h3 className="font-black text-gray-800 mb-4 flex items-center gap-2"><CalendarOff className="w-5 h-5 text-teal-600" /> Apply Leave</h3>
        {hasClassTeacher ? (
          <form className="space-y-4" onSubmit={handleSend}>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Leave Date</label>
              <input
                type="date"
                value={leaveDate}
                onChange={(e) => setLeaveDate(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-teal-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Full day or half day</label>
              <LeaveSessionPicker value={session} onChange={setSession} accent="teal" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Leave Reason</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value.slice(0, 500))}
                placeholder="Reason for leave…"
                rows={4}
                maxLength={500}
                className="w-full px-4 py-2 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-teal-500 resize-none"
                required
              />
              <p className="text-xs text-gray-400 mt-1 text-right">{reason.length}/500</p>
            </div>
            <button
              type="submit"
              disabled={sending}
              className="w-full bg-teal-500 hover:bg-teal-400 text-white py-3 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-70"
            >
              <Send className="w-5 h-5" />
              {sending ? "Submitting…" : "Submit"}
            </button>
          </form>
        ) : (
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-amber-800 text-sm">
            <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>Class teacher is not assigned for the class.</span>
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h3 className="font-black text-gray-800 mb-4">Your Leave Requests</h3>
        <div className="space-y-3">
          {myRequests.map(l => (
            <div key={l.id} className="border border-gray-200 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold text-gray-800 text-sm flex items-center gap-2 flex-wrap">{l.fromDate} <LeaveSessionTag session={l.leaveSession} /></h4>
                <span className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full font-semibold ${
                  l.status === "Approved" ? "bg-emerald-100 text-emerald-700" :
                  l.status === "Rejected" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                }`}>
                  {l.status === "Approved" ? <CheckCircle2 className="w-3 h-3" /> : l.status === "Rejected" ? <XCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                  {l.status}
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-2">{new Date(l.appliedAt).toLocaleDateString("en-IN")}</p>
              <p className="text-sm text-gray-600">{l.reason}</p>
              {l.status === "Pending" && (
                <div className="mt-3 flex justify-end">
                  <button onClick={() => handleWithdraw(l.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
                    Withdraw
                  </button>
                </div>
              )}
            </div>
          ))}
          {myRequests.length === 0 && (
            <p className="text-gray-500 text-sm text-center py-4">No leave requests yet</p>
          )}
        </div>
      </div>
    </div>
  );
}
