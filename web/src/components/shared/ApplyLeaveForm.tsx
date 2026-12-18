"use client";
import { useState, useMemo } from "react";
import { CalendarOff, Send, Clock, CheckCircle, XCircle } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { LeaveSessionPicker, LeaveSessionTag } from "@/components/shared/LeaveSessionPicker";
import { LEAVE_SESSION_DEFAULT, leaveDays, leaveSessionLabel, type LeaveSession } from "@/lib/leaveSession";

const STATUS_CONFIG: Record<string, { color: string; bg: string; icon: React.ElementType; label: string }> = {
  Pending: { color: "text-amber-700", bg: "bg-amber-50 border-amber-200", icon: Clock, label: "Pending" },
  Approved: { color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200", icon: CheckCircle, label: "Approved" },
  Rejected: { color: "text-red-700", bg: "bg-red-50 border-red-200", icon: XCircle, label: "Rejected" },
};

export function ApplyLeaveForm({ applicantType, applicantId, applicantName }: {
  applicantType: "Teacher" | "Staff";
  applicantId: number;
  applicantName: string;
}) {
  const { leaveApplications, addLeave, deleteLeave } = useSchoolData();
  const confirm = useConfirm();
  const [leaveDate, setLeaveDate] = useState("");
  const [reason, setReason] = useState("");
  const [session, setSession] = useState<LeaveSession>(LEAVE_SESSION_DEFAULT);
  const [saving, setSaving] = useState(false);

  const myRequests = useMemo(() =>
    leaveApplications
      .filter(l => l.applicantType === applicantType && l.applicantId === applicantId)
      .sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()),
    [leaveApplications, applicantType, applicantId]);

  const handleSubmit = async () => {
    if (!leaveDate || !reason.trim()) { alert("Fill all fields"); return; }
    if (!(await confirm(`Submit this leave application?\n\n${leaveDate}: ${leaveSessionLabel(session)}`))) return;
    setSaving(true);
    try {
      await addLeave({
        applicantId, applicantType, applicantName, classSection: "",
        leaveType: "Casual Leave", fromDate: leaveDate, toDate: leaveDate,
        totalDays: leaveDays(leaveDate, leaveDate, session), leaveSession: session, reason: reason.trim(), status: "Pending",
      });
      setLeaveDate(""); setReason(""); setSession(LEAVE_SESSION_DEFAULT);
    } finally {
      setSaving(false);
    }
  };

  const handleWithdraw = async (id: number) => {
    if (!(await confirm("Withdraw this leave application?"))) return;
    await deleteLeave(id);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4">
        <h3 className="font-black text-gray-700 flex items-center gap-2"><CalendarOff className="w-5 h-5 text-orange-500" /> Apply Leave</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Leave Date *</label>
            <input type="date" value={leaveDate} onChange={e => setLeaveDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-gray-600 mb-1">Full day or half day *</label>
            <LeaveSessionPicker value={session} onChange={setSession} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-gray-600 mb-1">Leave Reason *</label>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-400" placeholder="Reason for leave…" />
          </div>
        </div>
        <button onClick={handleSubmit} disabled={saving}
          className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 flex items-center gap-2">
          <Send className="w-4 h-4" />{saving ? "Submitting…" : "Submit"}
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
        <h4 className="font-black text-gray-700 mb-3">My Leave Requests</h4>
        <div className="space-y-2">
          {myRequests.length === 0 && <p className="text-sm text-gray-400 text-center py-6">No leave requests yet.</p>}
          {myRequests.map(l => {
            const cfg = STATUS_CONFIG[l.status] || STATUS_CONFIG.Pending;
            const Icon = cfg.icon;
            return (
              <div key={l.id} className="flex items-center justify-between gap-3 border border-gray-100 rounded-lg p-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-800 flex items-center gap-2 flex-wrap">{l.fromDate}{l.toDate && l.toDate !== l.fromDate ? ` to ${l.toDate}` : ""} <LeaveSessionTag session={l.leaveSession} /></p>
                  <p className="text-xs text-gray-500 truncate">{l.reason}</p>
                  {l.status !== "Pending" && l.reviewedBy && (
                    <p className="text-xs text-gray-400 mt-0.5">{l.status} by {l.reviewedBy}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${cfg.bg} ${cfg.color}`}>
                    <Icon className="w-3.5 h-3.5" />{cfg.label}
                  </div>
                  {l.status === "Pending" && (
                    <button onClick={() => handleWithdraw(l.id)}
                      className="px-2.5 py-1 text-xs font-semibold text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
                      Withdraw
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
