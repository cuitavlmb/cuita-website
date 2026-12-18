"use client";
import { useState, useMemo } from "react";
import { Search, Phone, CheckCircle, Clock, Trash2, Inbox } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";

const STATUS_CONFIG: Record<string, { color: string; bg: string; icon: React.ElementType; label: string }> = {
  New: { color: "text-amber-700", bg: "bg-amber-50 border-amber-200", icon: Clock, label: "New" },
  Contacted: { color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200", icon: CheckCircle, label: "Contacted" },
};

export function Enquiries() {
  const { enquiries, updateEnquiryStatus, deleteEnquiry } = useSchoolData();
  const confirm = useConfirm();
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => enquiries.filter(e => {
    if (statusFilter !== "All" && e.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return e.studentName.toLowerCase().includes(q) || e.parentName.toLowerCase().includes(q) || e.phone.includes(q);
    }
    return true;
  }), [enquiries, statusFilter, search]);

  const newCount = enquiries.filter(e => e.status === "New").length;
  const contactedCount = enquiries.filter(e => e.status === "Contacted").length;

  const handleMarkContacted = async (id: number) => {
    if (!(await confirm("Mark this enquiry as contacted?"))) return;
    await updateEnquiryStatus(id, "Contacted");
  };

  const handleDelete = async (id: number) => {
    if (!(await confirm("Delete this enquiry?", { danger: true, confirmLabel: "Delete" }))) return;
    await deleteEnquiry(id);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-black text-gray-800 flex items-center gap-2"><Inbox className="w-5 h-5 text-pink-500" /> Admission Enquiries</h2>
        <p className="text-sm text-gray-500 mt-0.5">Submissions from the website's Admission Enquiry form</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="min-w-0 bg-amber-50 rounded-xl p-4"><p className="text-2xl font-black text-amber-700">{newCount}</p><p className="text-xs text-gray-500 mt-0.5">New</p></div>
        <div className="min-w-0 bg-emerald-50 rounded-xl p-4"><p className="text-2xl font-black text-emerald-700">{contactedCount}</p><p className="text-xs text-gray-500 mt-0.5">Contacted</p></div>
        <div className="min-w-0 bg-blue-50 rounded-xl p-4"><p className="text-2xl font-black text-blue-700">{enquiries.length}</p><p className="text-xs text-gray-500 mt-0.5">Total</p></div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-wrap gap-3 items-end">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search student, parent, phone…"
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="All">All Status</option><option>New</option><option>Contacted</option>
        </select>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-16 text-center text-gray-400"><Inbox className="w-12 h-12 mx-auto mb-3 text-gray-300" /><p>No enquiries found</p></div>
        ) : filtered.map(enq => {
          const cfg = STATUS_CONFIG[enq.status] || STATUS_CONFIG.New;
          const Icon = cfg.icon;
          return (
            <div key={enq.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-4 flex items-start justify-between gap-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-black text-gray-800 break-all">{enq.studentName}</span>
                    {enq.classApplyingFor && <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{enq.classApplyingFor}</span>}
                  </div>
                  <p className="text-sm text-gray-600 mb-1 break-all">Parent: {enq.parentName}</p>
                  <a href={`tel:${enq.phone.replace(/\s+/g, "")}`} className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800 w-fit">
                    <Phone className="w-3.5 h-3.5" />{enq.phone}
                  </a>
                  <p className="text-xs text-gray-400 mt-1">Submitted: {enq.createdAt?.split("T")[0]}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${cfg.bg} ${cfg.color}`}><Icon className="w-3.5 h-3.5" />{cfg.label}</div>
                  {enq.status === "New" && (
                    <button onClick={() => handleMarkContacted(enq.id)} className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700"><CheckCircle className="w-3.5 h-3.5" />Mark Contacted</button>
                  )}
                  <button onClick={() => handleDelete(enq.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
