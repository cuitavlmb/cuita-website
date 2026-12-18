"use client";
import { useState, useMemo } from "react";
import { CheckCircle, XCircle, Clock, Search, AlertTriangle } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { ApplyLeaveForm } from "@/components/shared/ApplyLeaveForm";
import { LeaveSessionTag } from "@/components/shared/LeaveSessionPicker";

const STATUS_CONFIG: Record<string, { color: string; bg: string; icon: React.ElementType; label: string }> = {
  Pending: { color: "text-amber-700", bg: "bg-amber-50 border-amber-200", icon: Clock, label: "Pending" },
  Approved: { color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200", icon: CheckCircle, label: "Approved" },
  Rejected: { color: "text-red-700", bg: "bg-red-50 border-red-200", icon: XCircle, label: "Rejected" },
};

function SuperAdminLeaveReviewView() {
  const { leaveApplications, staffs, updateLeaveStatus, currentUser } = useSchoolData();
  const confirm = useConfirm();
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [search, setSearch] = useState("");

  const reviewable = useMemo(
    () => leaveApplications.filter(la => la.applicantType === "Teacher" || la.applicantType === "Staff"),
    [leaveApplications]
  );

  const filtered = useMemo(() => reviewable.filter(la => {
    if (statusFilter !== "All" && la.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return la.applicantName.toLowerCase().includes(q) || la.reason.toLowerCase().includes(q);
    }
    return true;
  }), [reviewable, statusFilter, search]);

  const pending = reviewable.filter(l => l.status === "Pending").length;
  const approved = reviewable.filter(l => l.status === "Approved").length;

  const roleLabel = (la: typeof reviewable[number]) =>
    la.applicantType === "Teacher" ? "Teacher" : (staffs.find(s => s.id === la.applicantId)?.role || "Staff");

  const handleAction = async (id: number, action: "Approved" | "Rejected") => {
    if (!(await confirm(`${action === "Approved" ? "Approve" : "Reject"} this leave application?`))) return;
    await updateLeaveStatus(id, action, currentUser.name, `${action} by ${currentUser.name}`);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="min-w-0 bg-amber-50 rounded-xl p-4"><p className="text-2xl font-black text-amber-700">{pending}</p><p className="text-xs text-gray-500 mt-0.5">Pending</p></div>
        <div className="min-w-0 bg-emerald-50 rounded-xl p-4"><p className="text-2xl font-black text-emerald-700">{approved}</p><p className="text-xs text-gray-500 mt-0.5">Approved</p></div>
        <div className="min-w-0 bg-blue-50 rounded-xl p-4"><p className="text-2xl font-black text-blue-700">{reviewable.length}</p><p className="text-xs text-gray-500 mt-0.5">Total</p></div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-wrap gap-3 items-end">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search applicant, reason…"
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="All">All Status</option><option>Pending</option><option>Approved</option><option>Rejected</option>
        </select>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400">No leave requests found</div>
        ) : filtered.map(la => {
          const cfg = STATUS_CONFIG[la.status] || STATUS_CONFIG.Pending;
          const Icon = cfg.icon;
          return (
            <div key={la.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-4 flex items-start justify-between gap-3 flex-wrap">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-black text-gray-800">{la.applicantName}</span>
                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{roleLabel(la)}</span>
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
    </div>
  );
}

function NoLinkedStaffWarning() {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-8 text-center">
      <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
      <p className="text-sm text-gray-600">Your account isn't linked to a staff record, so leave requests can't be submitted. Contact the Super Admin.</p>
    </div>
  );
}

export function LeaveManagement() {
  const { currentUser } = useSchoolData();

  if (currentUser.role === "accountant") {
    return currentUser.staffDbId != null
      ? <ApplyLeaveForm applicantType="Staff" applicantId={currentUser.staffDbId} applicantName={currentUser.name} />
      : <NoLinkedStaffWarning />;
  }

  return <SuperAdminLeaveReviewView />;
}
