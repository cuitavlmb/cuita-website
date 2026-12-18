"use client";
import { useState, useMemo, useEffect } from "react";
import { schoolDate } from "@/config/school.config";
import {
  Search, Users, BookOpen, Filter, X, Trash2, Eye, Plus,
  Download, CreditCard, UserX, UserCheck,
} from "lucide-react";
import {
  useSchoolData, Student, calcStudentTotalFee, ClassItem,
} from "@/context/SuperAdminDataContext";
import StudentProfile from "./StudentProfile";
import { AddEditStudentModal } from "./StudentManagement";
import { useConfirm } from "@/context/ConfirmContext";
import PersonAvatar from "@/components/shared/PersonAvatar";

const fmtINR    = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const classLabel = (id: string, classList: ClassItem[]) => classList.find(c => c.id === id)?.name ?? id;

// hideIds: the teacher view — SATS / PEN numbers are office-only
function exportToCSV(rows: Student[], routeMap: Map<number, string>, classList: ClassItem[], hideIds = false) {
  const headers = ["Student ID","Name","Class","Section","Roll No",...(hideIds ? [] : ["SATS No","PEN No"]),"Type","Hostel","Transport",...(hideIds ? [] : ["Total Fee","Paid","Due"])];
  const lines = rows.map(s => {
    const total = calcStudentTotalFee(s);
    const due   = Math.max(0, total - s.feesPaid);
    const transport = s.hasTransport && s.transportRouteId
      ? (routeMap.get(s.transportRouteId) || "Van")
      : s.hasHostel ? "N/A" : "Self";
    return [
      s.studentId || `STU-${String(s.id).padStart(5,"0")}`,
      `"${s.name.replace(/"/g,'""')}"`,
      classLabel(s.class, classList),
      s.section,
      s.rollNo,
      ...(hideIds ? [] : [s.satsNumber || "", s.penNumber || ""]),
      s.studentType,
      s.hasHostel ? "Yes" : "No",
      transport,
      ...(hideIds ? [] : [total, s.feesPaid, due]),
    ].join(",");
  });
  const csv  = [headers.join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = `students-export-${schoolDate()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function StudentsSection({ restrictToClasses, readOnly = false }: { restrictToClasses?: string[]; readOnly?: boolean }) {
  const { students, inactiveStudents, deactivateStudent, activateStudent, deleteStudent, loadInactiveStudents, routes, addStudent, updateStudent, classList, currentUser } = useSchoolData();
  const isAccountant = currentUser.role === "accountant";
  const confirm = useConfirm();
  const [tab,                 setTab]               = useState<"active"|"inactive">("active");
  const [selectedStudent,    setSelectedStudent]    = useState<Student|null>(null);
  const [selectedStudentTab, setSelectedStudentTab] = useState<"profile"|"fee-payment">("profile");
  const [showAddModal,       setShowAddModal]       = useState(false);
  const [addModalKey,        setAddModalKey]        = useState(0);
  const [feeDialogFor,       setFeeDialogFor]       = useState<{name:string;class:string}|null>(null);

  const [filterClass,       setFilterClass]       = useState("All");
  const [filterSection,     setFilterSection]     = useState("All");
  const [filterHostel,      setFilterHostel]      = useState("All");
  const [filterStudentType, setFilterStudentType] = useState("All");
  const [filterTransport,   setFilterTransport]   = useState("All");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (tab === "inactive") loadInactiveStudents();
  }, [tab, loadInactiveStudents]);

  useEffect(() => {
    if (readOnly && tab !== "active") setTab("active");
  }, [readOnly, tab]);

  const classStructure = useMemo(() => {
    if (restrictToClasses && restrictToClasses.length > 0) {
      return classList.filter(c => restrictToClasses.includes(c.id));
    }
    return classList;
  }, [classList, restrictToClasses]);

  const availableSections = useMemo(() => {
    if (filterClass === "All") return [];
    return classStructure.find(c => c.id === filterClass)?.sections ?? [];
  }, [filterClass, classStructure]);

  const routeMap = useMemo(() => {
    const m = new Map<number, string>();
    routes.forEach(r => m.set(r.id, r.routeNo));
    return m;
  }, [routes]);

  const sourceStudents = tab === "active" ? students : inactiveStudents;
  const filtered = useMemo(() => sourceStudents.filter(s => {
    if (filterClass  !== "All" && s.class  !== filterClass)  return false;
    if (filterSection !== "All" && s.section !== filterSection) return false;
    if (filterHostel !== "All" && s.hasHostel !== (filterHostel === "Yes")) return false;
    if (filterStudentType !== "All" && s.studentType !== filterStudentType) return false;
    if (filterTransport === "Van" && !s.hasTransport) return false;
    if (filterTransport === "Self" && s.hasTransport) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (s.name?.toLowerCase().includes(q)) || (s.rollNo?.toLowerCase().includes(q)) ||
             (s.admissionNumber?.toLowerCase().includes(q)) || (s.regNo?.toLowerCase().includes(q));
    }
    return true;
  }), [sourceStudents, filterClass, filterSection, filterHostel, filterStudentType, filterTransport, search]);

  const totalFeeSum  = filtered.reduce((s,st) => s + calcStudentTotalFee(st), 0);
  const totalPaidSum = filtered.reduce((s,st) => s + st.feesPaid, 0);
  const totalDueSum  = Math.max(0, totalFeeSum - totalPaidSum);

  if (selectedStudent) return readOnly ? (
    <StudentProfile
      student={selectedStudent}
      onBack={() => { setSelectedStudent(null); setSelectedStudentTab("profile"); }}
      canEditFees={false}
      initialTab={selectedStudentTab}
    />
  ) : (
    <StudentProfile
      student={selectedStudent}
      onBack={() => { setSelectedStudent(null); setSelectedStudentTab("profile"); }}
      canEditFees
      initialTab={selectedStudentTab}
      fixedAccountant={isAccountant ? currentUser.name : undefined}
    />
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-black text-gray-800 flex items-center gap-2"><Users className="w-5 h-5 text-blue-500" /> Students</h2>
          <p className="text-xs text-gray-400 mt-0.5">{filtered.length} student{filtered.length!==1?"s":""} shown</p>
        </div>
        {tab === "active" && !readOnly && (
          <button
            onClick={() => { setAddModalKey(k => k + 1); setShowAddModal(true); }}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 shadow-sm">
            <Plus className="w-4 h-4" /> Add Student
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        <button onClick={()=>setTab("active")}
          className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${tab==="active" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
          Students
        </button>
        {!readOnly && (
          <button onClick={()=>setTab("inactive")}
            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors flex items-center gap-1.5 ${tab==="inactive" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
            <UserX className="w-3.5 h-3.5" /> Inactive Students
          </button>
        )}
      </div>

      {/* Summary */}
      {!readOnly && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
          {[
            { label:"Total Students", value:String(filtered.length), color:"text-blue-600", bg:"bg-blue-50" },
            { label:"Fees Collected",  value:fmtINR(totalPaidSum),    color:"text-emerald-600", bg:"bg-emerald-50" },
            { label:"Fees Due",        value:fmtINR(totalDueSum),      color:"text-rose-600",   bg:"bg-rose-50" },
          ].map(c => (
            <div key={c.label} className={`min-w-0 ${c.bg} rounded-xl p-3 sm:p-4`}>
              <p className={`text-lg font-black ${c.color} break-words`}>{c.value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{c.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-semibold text-gray-700 flex items-center gap-1.5"><Filter className="w-3.5 h-3.5 text-gray-400" /> Filter Students</p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => exportToCSV(filtered, routeMap, classList, readOnly)}
              className="flex items-center gap-1.5 px-3 py-1 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700">
              <Download className="w-3 h-3" /> Export
            </button>
            <button onClick={() => { setFilterClass("All"); setFilterSection("All"); setFilterHostel("All"); setFilterStudentType("All"); setFilterTransport("All"); }} className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 px-2 py-2 min-h-8"><X className="w-3 h-3" /> Clear all</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block flex items-center gap-1"><BookOpen className="w-3 h-3" /> Class</label>
            <select value={filterClass} onChange={e=>{setFilterClass(e.target.value);setFilterSection("All");}} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
              <option value="All">All Classes</option>
              {classStructure.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">Section</label>
            <select value={filterSection} onChange={e=>setFilterSection(e.target.value)} disabled={filterClass==="All"} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:bg-gray-50 disabled:text-gray-400">
              <option value="All">All Sections</option>
              {availableSections.map(sec=><option key={sec} value={sec}>{sec}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">Hostel</label>
            <select value={filterHostel} onChange={e=>setFilterHostel(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
              <option value="All">All Students</option>
              <option value="Yes">Hostel Students</option>
              <option value="No">Non-Hostel</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">Student Type</label>
            <select value={filterStudentType} onChange={e=>setFilterStudentType(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
              <option value="All">All Types</option>
              <option value="Regular">Regular</option>
              <option value="New Admission">New Admission</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 mb-1 block">Transport</label>
            <select value={filterTransport} onChange={e=>setFilterTransport(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
              <option value="All">All Students</option>
              <option value="Van">Van Users</option>
              <option value="Self">Self Transport</option>
            </select>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name, roll no, admission no, reg no…"
          className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white shadow-sm" />
        {search && <button onClick={()=>setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[960px]">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                {["Name","Class / Sec","Roll No",...(readOnly ? [] : ["SATS No"]),"Type","Hostel","Transport",...(readOnly ? [] : ["Total Fee","Paid","Due"]),"Actions"].map(h=>(
                  <th key={h} className={`text-xs font-semibold text-gray-500 px-4 py-3 whitespace-nowrap ${["Total Fee","Paid","Due"].includes(h)?"text-right hidden md:table-cell":h==="Actions"?"text-center":"text-left"}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr><td colSpan={readOnly ? 7 : 11} className="text-center py-16 text-gray-400 text-sm">No students match the current filters.</td></tr>
              ) : filtered.map(s => {
                const totalFee = calcStudentTotalFee(s);
                const due = Math.max(0, totalFee - s.feesPaid);
                const studentRoute = routes.find(r => r.id === s.transportRouteId);
                return (
                  <tr key={s.id} onClick={() => setSelectedStudent(s)} className="hover:bg-blue-50/50 transition-colors cursor-pointer group">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <PersonAvatar personId={s.studentId} name={s.name} gender={s.gender} size="sm" />
                        <p className="font-semibold text-gray-800 text-sm leading-tight">{s.name}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-xs font-semibold text-gray-700">{classLabel(s.class, classList)}</span>
                      <span className="ml-1.5 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full">{s.section}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500 whitespace-nowrap">{s.rollNo}</td>
                    {!readOnly && <td className="px-4 py-3 font-mono text-xs text-gray-500 whitespace-nowrap">{s.satsNumber || "—"}</td>}
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded ${s.studentType==="New Admission"?"bg-blue-100 text-blue-700":"bg-gray-100 text-gray-700"}`}>
                        {s.studentType==="New Admission"?"New":"Regular"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center"><span className={`text-xs font-bold px-2 py-0.5 rounded ${s.hasHostel?"bg-green-100 text-green-700":"bg-gray-100 text-gray-600"}`}>{s.hasHostel?"Yes":"No"}</span></td>
                    <td className="px-4 py-3 text-center whitespace-nowrap"><span className={`text-xs font-bold px-2 py-0.5 rounded ${s.hasTransport&&studentRoute?"bg-blue-100 text-blue-700":"bg-gray-100 text-gray-600"}`}>{s.hasTransport&&studentRoute?studentRoute.routeNo:s.hasHostel?"N/A":"Self"}</span></td>
                    {!readOnly && <>
                    <td className="px-4 py-3 text-right text-xs text-gray-600 hidden md:table-cell whitespace-nowrap">{fmtINR(totalFee)}</td>
                    <td className="px-4 py-3 text-right text-xs text-emerald-600 font-medium hidden md:table-cell whitespace-nowrap">{fmtINR(s.feesPaid)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap"><span className={`text-xs font-semibold ${due>0?"text-rose-600":"text-emerald-600"}`}>{due>0?fmtINR(due):"Paid ✓"}</span></td>
                    </>}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2" onClick={e=>e.stopPropagation()}>
                        <button onClick={()=>setSelectedStudent(s)} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-lg"><Eye className="w-3.5 h-3.5" />View</button>
                        {!readOnly && (tab === "active" ? (
                          <button onClick={async () => { if (await confirm(`Mark ${s.name} inactive? Their record stays in the database and can be restored later, but they will be excluded from all dashboards and totals.`, { danger: true })) deactivateStudent(s.id); }}
                            className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-amber-600 hover:bg-amber-50 rounded-lg">
                            <UserX className="w-3.5 h-3.5" />Mark Inactive
                          </button>
                        ) : (
                          <>
                            <button onClick={async () => { if (await confirm(`Activate ${s.name}? They will reappear in all dashboards, fee totals, and reports.`)) activateStudent(s.id); }}
                              className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-green-600 hover:bg-green-50 rounded-lg">
                              <UserCheck className="w-3.5 h-3.5" />Activate
                            </button>
                            <button onClick={async () => { if (await confirm(`Permanently delete ${s.name}? This cannot be undone and will remove all their fee and history records.`, { danger: true, confirmLabel: "Delete" })) deleteStudent(s.id); }}
                              className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg">
                              <Trash2 className="w-3.5 h-3.5" />Delete Permanently
                            </button>
                          </>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {/* Totals row aligned under respective columns */}
            {filtered.length > 0 && !readOnly && (
              <tfoot>
                <tr className="border-t-2 border-gray-200 bg-gray-50 font-semibold">
                  <td colSpan={7} className="px-4 py-3 text-xs text-gray-500">{filtered.length} record{filtered.length!==1?"s":""}</td>
                  <td className="px-4 py-3 text-right text-xs text-gray-800 hidden md:table-cell whitespace-nowrap">
                    <div className="text-gray-400 font-normal text-xs">Total Fee</div>
                    <div className="font-bold">{fmtINR(totalFeeSum)}</div>
                  </td>
                  <td className="px-4 py-3 text-right text-xs hidden md:table-cell whitespace-nowrap">
                    <div className="text-gray-400 font-normal text-xs">Collected</div>
                    <div className="font-bold text-emerald-600">{fmtINR(totalPaidSum)}</div>
                  </td>
                  <td className="px-4 py-3 text-right text-xs whitespace-nowrap">
                    <div className="text-gray-400 font-normal text-xs">Due</div>
                    <div className="font-bold text-rose-600">{fmtINR(totalDueSum)}</div>
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Add Student modal */}
      {!readOnly && showAddModal && (
        <AddEditStudentModal
          key={addModalKey}
          student={null}
          routes={routes}
          onClose={() => setShowAddModal(false)}
          onSave={async (data) => {
            if (!(await confirm(`Add new student "${(data as any).name}"?`))) return;
            const result = await addStudent(data as any);
            setFeeDialogFor({ name: (data as any).name, class: (data as any).class });
            return result;
          }}
        />
      )}

      {/* Fee payment options dialog — shown after successfully adding a student */}
      {!readOnly && feeDialogFor && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                <CreditCard className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-800">Student Added Successfully!</h3>
                <p className="text-xs text-gray-500 mt-0.5">{feeDialogFor.name}</p>
              </div>
            </div>
            <p className="text-sm text-gray-700">
              Would you like to go to the <strong>Fee &amp; Payment</strong> screen for this student now?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  const s = students.find(st =>
                    st.name === feeDialogFor.name &&
                    st.class === feeDialogFor.class
                  );
                  setFeeDialogFor(null);
                  if (s) { setSelectedStudentTab("fee-payment"); setSelectedStudent(s); }
                }}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-colors">
                <CreditCard className="w-4 h-4" /> Yes, Go to Fee &amp; Payment
              </button>
              <button
                onClick={() => setFeeDialogFor(null)}
                className="flex-1 px-4 py-2.5 border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-xl text-sm font-semibold transition-colors">
                Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
