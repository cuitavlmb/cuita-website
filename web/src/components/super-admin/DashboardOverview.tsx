"use client";
import { formatTime12 } from "@/lib/time12";
import UpcomingEventsStrip from "@/components/shared/UpcomingEventsStrip";
import { academicYearStart, academicYearRangeLabel, schoolDate } from "@/config/school.config";
import { useState, useMemo } from "react";
import {
  Users, GraduationCap, IndianRupee, TrendingDown, TrendingUp,
  ArrowLeft, Receipt, UserRound, UserCheck, UserPlus, Award, UserX,
  ShieldCheck, Calendar, ChevronRight, Search, Filter,
  Wallet,
} from "lucide-react";
import { useSchoolData, Student, FeeCollection, ExpenditureRecord, calcStudentTotalFee } from "@/context/SuperAdminDataContext";
import StudentProfile from "./StudentProfile";

const fmt  = (n: number) => "₹" + n.toLocaleString("en-IN");
const fmtL = (n: number) => fmt(n);
const fmtDate = (d: string) => {
  if (!d) return "";
  const [y, m, day] = d.split("-");
  const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${day} ${M[+m-1]} ${y}`;
};

type NavPage =
  | { page: "student-list"; title: string; list: Student[] }
  | { page: "student-detail"; student: Student }
  | { page: "fin-summary"; title: string; entries: FEntry[]; total: number; color: string; isAccountant: boolean }
  | { page: "acc-detail"; name: string };

interface FEntry { label: string; amount: number; count?: number }

function StudentListView({ title, list, onBack, onStudent }: { title: string; list: Student[]; onBack: () => void; onStudent: (s: Student) => void }) {
  const [search, setSearch] = useState("");
  const [cls, setCls] = useState("all");
  const [sec, setSec] = useState("all");
  const { classList } = useSchoolData();
  const clsOptions = useMemo(() => [...new Set(list.map(s => s.class))].sort((a,b) => {
    const o = classList.map(c => c.id);
    return o.indexOf(a) - o.indexOf(b);
  }), [list, classList]);
  const secOptions = useMemo(() => {
    const base = cls === "all" ? list : list.filter(s => s.class === cls);
    return [...new Set(base.map(s => s.section))].sort();
  }, [list, cls]);
  const filtered = useMemo(() => list.filter(s => {
    if (cls !== "all" && s.class !== cls) return false;
    if (sec !== "all" && s.section !== sec) return false;
    if (search && !s.name.toLowerCase().includes(search.toLowerCase()) && !s.rollNo.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [list, cls, sec, search]);
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] rounded-2xl p-5 text-white">
        <h2 className="text-xl font-black">{title}</h2>
        <p className="text-white/60 text-sm mt-0.5">{list.length} students · {filtered.length} shown</p>
      </div>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-wrap gap-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name / Roll No…" className="pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none w-44" />
        </div>
        <select value={cls} onChange={e => { setCls(e.target.value); setSec("all"); }} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="all">All Classes</option>
          {clsOptions.map(c => <option key={c} value={c}>{classList.find(cl=>cl.id===c)?.name ?? c}</option>)}
        </select>
        <select value={sec} onChange={e => setSec(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="all">All Sections</option>
          {secOptions.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className="ml-auto flex items-center text-xs text-gray-400"><Filter className="w-3 h-3 mr-1" />{filtered.length} result{filtered.length !== 1 ? "s" : ""}</span>
      </div>
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["#","Name","Class","Total Fee","Paid","Balance"].map(h => (
                  <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap ${h=="#"||h==="Name"||h==="Class" ? "text-left" : "text-right"}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.slice(0,100).map((s,i) => {
                const total = calcStudentTotalFee(s);
                const bal = total - s.feesPaid;
                return (
                  <tr key={s.id} onClick={() => onStudent(s)} className="hover:bg-blue-50/40 cursor-pointer transition-colors group">
                    <td className="px-4 py-2.5 text-gray-400 text-xs">{i+1}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-gray-800 group-hover:text-blue-700 transition-colors">{s.name}</p>
                      <p className="text-xs text-gray-400">{s.rollNo}</p>
                    </td>
                    <td className="px-4 py-2.5 text-gray-600 text-sm">
                      {classList.find(c=>c.id===s.class)?.name ?? s.class} · <span className="text-gray-400">{s.section}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-gray-700">{fmtL(total)}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">{fmtL(s.feesPaid)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <span className={`font-semibold ${bal > 0 ? "text-red-600" : "text-emerald-600"}`}>{bal > 0 ? fmtL(bal) : "Paid"}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length > 100 && <div className="text-center text-xs text-gray-400 py-2 bg-gray-50 border-t">Showing 100 of {filtered.length}</div>}
        {filtered.length === 0 && <div className="py-8 text-center text-gray-400">No students match the filter</div>}
      </div>
    </div>
  );
}

function AccountantDetailView({ name, onBack, onStudent }: { name: string; onBack: () => void; onStudent: (s: Student) => void }) {
  const { students, feeCollections, expenditureRecords } = useSchoolData();
  const [tab, setTab] = useState<"collections"|"expenditures">("collections");
  const [search, setSearch] = useState("");
  const cols = useMemo(() => feeCollections.filter(c => c.collectedBy === name).sort((a,b) => b.date.localeCompare(a.date)), [feeCollections, name]);
  const exps = useMemo(() => expenditureRecords.filter(e => e.addedBy === name).sort((a,b) => b.date.localeCompare(a.date)), [expenditureRecords, name]);
  const totalCollected = cols.reduce((s,c) => s+c.amount, 0);
  const totalSpent     = exps.reduce((s,e) => s+e.amount, 0);
  const filteredCols = useMemo(() => {
    if (!search) return cols;
    const q = search.toLowerCase();
    return cols.filter(c => c.studentName?.toLowerCase().includes(q) || c.receiptNo?.toLowerCase().includes(q));
  }, [cols, search]);
  const filteredExps = useMemo(() => {
    if (!search) return exps;
    const q = search.toLowerCase();
    return exps.filter(e => e.description.toLowerCase().includes(q) || e.category?.toLowerCase().includes(q));
  }, [exps, search]);
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] rounded-2xl p-5 text-white">
        <h2 className="text-xl font-black">{name}</h2>
        <p className="text-white/60 text-sm mt-0.5">Financial Activity</p>
        <div className="flex gap-6 mt-3">
          <div><p className="text-teal-300 text-xs font-semibold">Total Collected</p><p className="text-white font-black text-lg">{fmtL(totalCollected)}</p><p className="text-white/50 text-xs">{cols.length} transactions</p></div>
          <div><p className="text-rose-300 text-xs font-semibold">Total Expenditure</p><p className="text-white font-black text-lg">{fmtL(totalSpent)}</p><p className="text-white/50 text-xs">{exps.length} entries</p></div>
        </div>
      </div>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-2 flex gap-2">
        <button onClick={() => setTab("collections")} className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-colors ${tab==="collections" ? "bg-[#0f1e3d] text-white" : "text-gray-500 hover:bg-gray-50"}`}>Collections ({cols.length})</button>
        <button onClick={() => setTab("expenditures")} className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-colors ${tab==="expenditures" ? "bg-[#0f1e3d] text-white" : "text-gray-500 hover:bg-gray-50"}`}>Expenditures ({exps.length})</button>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder={tab==="collections" ? "Search student, receipt…" : "Search description…"} className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-blue-400" />
      </div>
      {tab==="collections" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead className="bg-gray-50 border-b"><tr>{["Date","Student","Class","Receipt No.","Mode","Amount"].map(h => <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-500 uppercase whitespace-nowrap ${h==="Amount"?"text-right":"text-left"}`}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-50">
                {filteredCols.map(c => {
                  const student = students.find(s => s.id === c.studentId);
                  return (
                    <tr key={c.id} onClick={() => student && onStudent(student)} className={`hover:bg-blue-50/40 transition-colors ${student?"cursor-pointer":""}`}>
                      <td className="px-4 py-2.5 text-gray-500 text-xs whitespace-nowrap">{fmtDate(c.date)}<br/>{formatTime12(c.time)}</td>
                      <td className="px-4 py-2.5"><p className="font-semibold text-gray-800">{c.studentName}</p><p className="text-xs text-gray-400">{c.admissionNumber}</p></td>
                      <td className="px-4 py-2.5 text-gray-600 text-xs">{c.class} · {c.section}</td>
                      <td className="px-4 py-2.5 text-xs font-mono text-gray-600">{c.receiptNo}</td>
                      <td className="px-4 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${c.paymentMode==="Cash"?"bg-green-100 text-green-700":c.paymentMode==="UPI"||c.paymentMode==="Online"?"bg-blue-100 text-blue-700":"bg-orange-100 text-orange-700"}`}>{c.paymentMode}</span></td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700">{fmt(c.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-gray-200"><tr className="bg-gray-50"><td colSpan={5} className="px-4 py-3 font-black text-gray-700">TOTAL</td><td className="px-4 py-3 text-right font-black text-emerald-700">{fmt(filteredCols.reduce((s,c)=>s+c.amount,0))}</td></tr></tfoot>
            </table>
          </div>
          {filteredCols.length===0 && <div className="py-8 text-center text-gray-400">No collections found</div>}
        </div>
      )}
      {tab==="expenditures" && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead className="bg-gray-50 border-b"><tr>{["Date","Description","Category","Paid To","Mode","Amount"].map(h => <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-500 uppercase whitespace-nowrap ${h==="Amount"?"text-right":"text-left"}`}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-50">
                {filteredExps.map(e => (
                  <tr key={e.id} className="hover:bg-red-50/30 transition-colors">
                    <td className="px-4 py-2.5 text-gray-500 text-xs whitespace-nowrap">{fmtDate(e.date)}<br/>{formatTime12(e.time)}</td>
                    <td className="px-4 py-2.5"><p className="font-semibold text-gray-800">{e.description}</p><p className="text-xs text-gray-400">{e.receiptNo}</p></td>
                    <td className="px-4 py-2.5 text-xs"><span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full">{e.category}</span></td>
                    <td className="px-4 py-2.5 text-gray-600 text-xs">{e.paidTo}</td>
                    <td className="px-4 py-2.5 text-xs text-gray-500">{e.paymentMode}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-red-600">{fmt(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-gray-200"><tr className="bg-gray-50"><td colSpan={5} className="px-4 py-3 font-black text-gray-700">TOTAL SPENT</td><td className="px-4 py-3 text-right font-black text-red-600">{fmt(filteredExps.reduce((s,e)=>s+e.amount,0))}</td></tr></tfoot>
            </table>
          </div>
          {filteredExps.length===0 && <div className="py-8 text-center text-gray-400">No expenditures found</div>}
        </div>
      )}
    </div>
  );
}

function FinancialSummaryView({ title, entries, total, color, isAccountant, onBack, onAccountant }: { title: string; entries: FEntry[]; total: number; color: string; isAccountant: boolean; onBack: () => void; onAccountant: (name: string) => void; }) {
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors"><ArrowLeft className="w-4 h-4" /> Back</button>
      <div className={`bg-gradient-to-r ${color} rounded-2xl p-5 text-white`}>
        <h2 className="text-xl font-black">{title}</h2>
        <p className="text-white/60 text-sm mt-0.5">Total: {fmtL(total)}</p>
      </div>
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
        {entries.length === 0 ? <div className="py-12 text-center text-gray-400">No data</div> : (
          <table className="w-full text-sm min-w-[640px]">
            <thead className="bg-gray-50 border-b"><tr>
              <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">#</th>
              <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{isAccountant ? "Accountant" : "Category"}</th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">Transactions</th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">Amount</th>
              <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">% of Total</th>
              {isAccountant && <th className="px-5 py-3 text-center text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">Action</th>}
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {entries.map((e,i) => (
                <tr key={i} onClick={() => isAccountant && onAccountant(e.label)} className={`hover:bg-gray-50 transition-colors ${isAccountant?"cursor-pointer group":""}`}>
                  <td className="px-5 py-3 text-gray-400 text-xs">{i+1}</td>
                  <td className="px-5 py-3 font-semibold text-gray-800 group-hover:text-blue-700">{e.label}</td>
                  <td className="px-5 py-3 text-right text-gray-500">{e.count ?? "—"}</td>
                  <td className="px-5 py-3 text-right font-bold text-gray-800">{fmt(e.amount)}</td>
                  <td className="px-5 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-16 bg-gray-200 rounded-full h-1.5"><div className="bg-blue-500 h-1.5 rounded-full" style={{ width:`${total>0?(e.amount/total*100):0}%` }} /></div>
                      <span className="text-xs text-gray-500 w-8 text-right">{total>0?(e.amount/total*100).toFixed(1):0}%</span>
                    </div>
                  </td>
                  {isAccountant && <td className="px-5 py-3 text-center"><span className="text-xs text-blue-600 font-semibold group-hover:underline flex items-center justify-center gap-1">View <ChevronRight className="w-3 h-3" /></span></td>}
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-gray-200"><tr className="bg-gray-50">
              <td colSpan={3} className="px-5 py-3 font-black text-gray-700 text-sm">TOTAL</td>
              <td className="px-5 py-3 text-right font-black text-gray-900">{fmt(total)}</td>
              <td colSpan={isAccountant?2:1} className="px-5 py-3 text-right text-xs text-gray-500">100%</td>
            </tr></tfoot>
          </table>
        )}
      </div>
    </div>
  );
}

export function SuperAdminDashboardOverview({ onViewEvents }: { onViewEvents?: () => void } = {}) {
  const { students, teachers, staffs, routes, feeCollections, expenditureRecords, classList, institutionName, academicYear, currentUser } = useSchoolData();
  const isAccountant = currentUser.role === "accountant";
  const liveDate = useMemo(() => new Date().toLocaleDateString("en-IN", { weekday:"long", day:"2-digit", month:"long", year:"numeric" }), []);
  const [navStack, setNavStack] = useState<NavPage[]>([]);
  const push = (p: NavPage) => setNavStack(s => [...s, p]);
  const pop  = () => setNavStack(s => s.slice(0, -1));
  const current = navStack[navStack.length - 1] ?? null;

  const today     = schoolDate();
  const yesterday = (() => { const d = new Date(); d.setDate(d.getDate()-1); return schoolDate(d); })();
  const yStart    = academicYearStart();   // the school year (starts in the month set in config/school.config.ts), not the calendar year

  const filteredStudents = students;
  const filteredTeachers = teachers;
  const filteredStaffs   = staffs;
  const filteredCols     = feeCollections;

  // A student with no fee payment yet counts as "Not Admitted" regardless of type.
  // Among paid students, the Regular vs New split follows the explicit studentType chosen on the form.
  const rteStudents   = useMemo(() => filteredStudents.filter(s => s.isRTO), [filteredStudents]);
  const notAdmitted   = useMemo(() => filteredStudents.filter(s => !s.isRTO && s.feesPaid===0), [filteredStudents]);
  const newAdmissions = useMemo(() => filteredStudents.filter(s => !s.isRTO && s.feesPaid>0 && s.studentType==="New Admission"), [filteredStudents]);
  const regular       = useMemo(() => filteredStudents.filter(s => !s.isRTO && s.feesPaid>0 && s.studentType!=="New Admission"), [filteredStudents]);

  const todayCols   = useMemo(() => filteredCols.filter(c=>c.date===today && (!isAccountant||c.collectedBy===currentUser.name)), [filteredCols, today, isAccountant, currentUser.name]);
  const todayColAmt = useMemo(() => todayCols.reduce((s,c)=>s+c.amount,0), [todayCols]);
  const todayExpRecs= useMemo(() => expenditureRecords.filter(e=>e.date===today && (!isAccountant||e.addedBy===currentUser.name)), [expenditureRecords, today, isAccountant, currentUser.name]);
  const todayExpAmt = useMemo(() => todayExpRecs.reduce((s,e)=>s+e.amount,0), [todayExpRecs]);
  const yestCols    = useMemo(() => filteredCols.filter(c=>c.date===yesterday && (!isAccountant||c.collectedBy===currentUser.name)), [filteredCols, yesterday, isAccountant, currentUser.name]);
  const yestColAmt  = useMemo(() => yestCols.reduce((s,c)=>s+c.amount,0), [yestCols]);
  const yestExpRecs = useMemo(() => expenditureRecords.filter(e=>e.date===yesterday && (!isAccountant||e.addedBy===currentUser.name)), [expenditureRecords, yesterday, isAccountant, currentUser.name]);
  const yestExpAmt  = useMemo(() => yestExpRecs.reduce((s,e)=>s+e.amount,0), [yestExpRecs]);
  const yearColAmt  = useMemo(() => filteredCols.filter(c=>c.date>=yStart).reduce((s,c)=>s+c.amount,0), [filteredCols, yStart]);
  const yearExpAmt  = useMemo(() => expenditureRecords.filter(e=>e.date>=yStart).reduce((s,e)=>s+e.amount,0), [expenditureRecords, yStart]);

  const buildAccBreakdown = (cols: FeeCollection[]) => {
    const map = new Map<string,{amount:number;count:number}>();
    cols.forEach(c => { const k=c.collectedBy||"Unknown"; const v=map.get(k)||{amount:0,count:0}; map.set(k,{amount:v.amount+c.amount,count:v.count+1}); });
    return Array.from(map.entries()).map(([label,{amount,count}]) => ({label,amount,count}));
  };
  const buildCatBreakdown = (recs: ExpenditureRecord[]) => {
    const map = new Map<string,number>();
    recs.forEach(e => map.set(e.category||"Other",(map.get(e.category||"Other")||0)+e.amount));
    return Array.from(map.entries()).map(([label,amount]) => ({label,amount}));
  };

  const sectionData = useMemo(() => classList
    .filter(c => /^\d+$/.test(c.id))
    .sort((a,b) => Number(a.id) - Number(b.id))
    .map(c => ({ class:`Cls ${c.id}`, classId:c.id,
      A:filteredStudents.filter(s=>s.class===c.id&&s.section==="A").length,
      B:filteredStudents.filter(s=>s.class===c.id&&s.section==="B").length,
      C:filteredStudents.filter(s=>s.class===c.id&&s.section==="C").length,
    })), [filteredStudents, classList]);

  const bbsLkgUkg = useMemo(() => classList.filter(c=>["BBS","LKG","UKG"].includes(c.id)).map(c => ({
    class:c.id, name:c.name, count:filteredStudents.filter(s=>s.class===c.id).length,
  })), [filteredStudents, classList]);

  const maxSec = Math.max(...sectionData.flatMap(d=>[d.A,d.B,d.C]),1);

  const allTimeTotalCollected = useMemo(() => feeCollections.reduce((s,c)=>s+c.amount,0), [feeCollections]);
  const allTimeTotalExpenditure = useMemo(() => expenditureRecords.reduce((s,e)=>s+e.amount,0), [expenditureRecords]);
  const totalFeeDue = useMemo(() => filteredStudents.reduce((sum,s) => sum+calcStudentTotalFee(s),0), [filteredStudents]);

  if (current?.page==="student-detail") return <StudentProfile student={current.student} onBack={pop} fixedAccountant={isAccountant ? currentUser.name : undefined} />;
  if (current?.page==="student-list") return <StudentListView title={current.title} list={current.list} onBack={pop} onStudent={s => push({page:"student-detail",student:s})} />;
  if (current?.page==="fin-summary") return <FinancialSummaryView title={current.title} entries={current.entries} total={current.total} color={current.color} isAccountant={current.isAccountant} onBack={pop} onAccountant={name=>push({page:"acc-detail",name})} />;
  if (current?.page==="acc-detail") return <AccountantDetailView name={current.name} onBack={pop} onStudent={s=>push({page:"student-detail",student:s})} />;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] rounded-2xl p-6 text-white flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-teal-300 text-sm font-semibold mb-1">Welcome back,</p>
          <h2 className="text-2xl font-black">{currentUser.name}</h2>
          <p className="text-gray-300 text-sm mt-1">{institutionName||"School Management"}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="bg-teal-500/20 border border-teal-400/40 text-teal-300 text-xs px-3 py-1.5 rounded-full font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> {isAccountant ? "Accountant" : currentUser.name}
          </span>
          <span className="text-gray-400 text-xs flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> {liveDate}</span>
        </div>
      </div>

      {/* Upcoming events: only when there are some */}
      <UpcomingEventsStrip onViewAll={onViewEvents} />

      {/* Student Metrics */}
      <div>
        <p className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Student Metrics — click card for student list</p>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { title:"Total Students",   count:filteredStudents.length, list:filteredStudents, color:"blue",   icon:Users,     desc:"All enrolled" },
            { title:"Regular Students", count:regular.length,          list:regular,          color:"green",  icon:UserCheck, desc:"Prev. year, paying" },
            { title:"New Admissions",   count:newAdmissions.length,    list:newAdmissions,    color:"teal",   icon:UserPlus,  desc:`Admitted ${academicYear}` },
            { title:"RTE Admitted",     count:rteStudents.length,      list:rteStudents,      color:"orange", icon:Award,     desc:"Free education" },
            { title:"Not Admitted",     count:notAdmitted.length,      list:notAdmitted,      color:"red",    icon:UserX,     desc:"Fee not paid" },
          ].map(card => {
            const Icon = card.icon;
            const cm: Record<string,{bg:string;text:string;hover:string;val:string}> = {
              blue:{bg:"bg-blue-100",text:"text-blue-700",hover:"hover:border-blue-300",val:"text-blue-700"},
              green:{bg:"bg-green-100",text:"text-green-700",hover:"hover:border-green-300",val:"text-green-700"},
              teal:{bg:"bg-teal-100",text:"text-teal-700",hover:"hover:border-teal-300",val:"text-teal-700"},
              orange:{bg:"bg-orange-100",text:"text-orange-700",hover:"hover:border-orange-300",val:"text-orange-600"},
              red:{bg:"bg-red-100",text:"text-red-700",hover:"hover:border-red-300",val:"text-red-600"},
            };
            const c = cm[card.color];
            return (
              <button key={card.title} onClick={() => push({page:"student-list",title:card.title,list:card.list})}
                className={`bg-white rounded-2xl shadow-sm border border-gray-100 p-4 text-left ${c.hover} hover:shadow-md transition-all group`}>
                <div className={`w-9 h-9 ${c.bg} rounded-xl flex items-center justify-center mb-3`}><Icon className={`w-[18px] h-[18px] ${c.text}`} /></div>
                <p className={`text-3xl font-black ${c.val} leading-none`}>{card.count}</p>
                <p className="text-gray-600 text-xs mt-1.5 font-semibold">{card.title}</p>
                <p className="text-gray-400 text-[10px] mt-0.5">{card.desc}</p>
                <p className={`text-[10px] ${c.text} mt-1 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity`}>View list <ChevronRight className="w-2.5 h-2.5" /></p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Staff Metrics */}
      <div>
        <p className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1.5"><UserRound className="w-3.5 h-3.5" /> Staff Metrics</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label:"Total Teachers", count:filteredTeachers.length, bg:"from-emerald-500 to-green-600", icon:GraduationCap },
            { label:"Support Staff",  count:filteredStaffs.length,   bg:"from-sky-500 to-blue-600",     icon:UserRound },
            { label:"Total Faculty",  count:filteredTeachers.length+filteredStaffs.length, bg:"from-violet-500 to-purple-600", icon:Users },
          ].map(m => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-4 min-w-0">
                <div className={`w-12 h-12 bg-gradient-to-br ${m.bg} rounded-xl flex items-center justify-center flex-shrink-0`}><Icon className="w-6 h-6 text-white" /></div>
                <div className="min-w-0"><p className="text-3xl font-black text-gray-800 leading-none">{m.count}</p><p className="text-gray-500 text-xs mt-1 truncate">{m.label}</p></div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Annual Financial Summary */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <p className="text-xs font-black text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-1.5"><IndianRupee className="w-3.5 h-3.5" /> Annual Fee Summary ({academicYear})</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="min-w-0 text-center"><p className="text-2xl font-black text-gray-800 break-words">{fmtL(totalFeeDue)}</p><p className="text-xs text-gray-500 mt-1">Total Fee Due</p></div>
          <div className="min-w-0 text-center"><p className="text-2xl font-black text-emerald-700 break-words">{fmtL(allTimeTotalCollected)}</p><p className="text-xs text-gray-500 mt-1">Total Collected</p></div>
          <div className="min-w-0 text-center"><p className="text-2xl font-black text-red-600 break-words">{fmtL(Math.max(0, totalFeeDue-allTimeTotalCollected))}</p><p className="text-xs text-gray-500 mt-1">Pending</p></div>
        </div>
        <div className="mt-4 bg-gray-50 rounded-xl p-3 flex items-center justify-between text-xs">
          <span className="text-gray-500">Total Expenditure (all time)</span>
          <span className="font-black text-red-700">{fmtL(allTimeTotalExpenditure)}</span>
        </div>
      </div>

      {/* Financial Metrics */}
      <div>
        <p className="text-xs font-black text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1.5"><IndianRupee className="w-3.5 h-3.5" /> Financial Metrics</p>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {[
            { label:"Today&apos;s Collection",    amount:todayColAmt,  sub:`${todayCols.length} transactions`,   bg:"from-emerald-500 to-green-600",  icon:Receipt,     clickable:true, onClick:()=>push({page:"fin-summary",title:"Today's Collection — Accountant-wise",entries:buildAccBreakdown(todayCols),total:todayColAmt,color:"from-emerald-600 to-green-700",isAccountant:true}) },
            { label:"Today&apos;s Expenditure",   amount:todayExpAmt,  sub:"As of today",                       bg:"from-rose-500 to-red-600",        icon:TrendingDown, clickable:true, onClick:()=>push({page:"fin-summary",title:"Today's Expenditure — Category-wise",entries:buildCatBreakdown(todayExpRecs),total:todayExpAmt,color:"from-rose-600 to-red-700",isAccountant:false}) },
            { label:"Yesterday&apos;s Collection",amount:yestColAmt,   sub:`${yestCols.length} transactions`,   bg:"from-teal-500 to-cyan-600",       icon:Receipt,     clickable:true, onClick:()=>push({page:"fin-summary",title:"Yesterday's Collection — Accountant-wise",entries:buildAccBreakdown(yestCols),total:yestColAmt,color:"from-teal-600 to-cyan-700",isAccountant:true}) },
            { label:"Yesterday&apos;s Expenditure",amount:yestExpAmt,  sub:"Previous day",                      bg:"from-orange-500 to-amber-600",    icon:TrendingDown, clickable:true, onClick:()=>push({page:"fin-summary",title:"Yesterday's Expenditure — Category-wise",entries:buildCatBreakdown(yestExpRecs),total:yestExpAmt,color:"from-orange-600 to-amber-700",isAccountant:false}) },
            { label:"Year Total Collection",       amount:yearColAmt,  sub:academicYearRangeLabel(), bg:"from-sky-500 to-blue-600",        icon:TrendingUp,  clickable:false, onClick:()=>{} },
            { label:"Year Total Expenditure",      amount:yearExpAmt,  sub:academicYearRangeLabel(), bg:"from-violet-600 to-purple-700",   icon:TrendingDown, clickable:false, onClick:()=>{} },
          ].map(card => {
            const Icon = card.icon;
            const lbl = card.label.replace(/&apos;/g, "'");
            return (
              <button key={lbl} onClick={card.clickable ? card.onClick : undefined}
                className={`min-w-0 bg-gradient-to-br ${card.bg} text-white rounded-2xl shadow p-4 sm:p-5 text-left transition-all group ${card.clickable?"hover:shadow-lg hover:scale-[1.02] cursor-pointer":"cursor-default"}`}>
                <div className="flex items-center gap-2 mb-3 min-w-0"><Icon className="w-4 h-4 text-white/70 flex-shrink-0" /><p className="text-white/80 text-xs font-semibold truncate">{lbl}</p></div>
                <p className="text-lg sm:text-xl md:text-2xl font-black break-words">{fmtL(card.amount)}</p>
                <p className="text-white/60 text-xs mt-1">{card.sub}</p>
                {card.clickable && <p className="text-white/70 text-xs mt-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">View breakdown <ChevronRight className="w-3 h-3" /></p>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section chart — Classes 1-10 */}
      <div className="bg-white rounded-2xl shadow p-6">
        <div className="flex items-center justify-between mb-1 flex-wrap gap-3">
          <div><h3 className="font-bold text-gray-800">Section-wise Students — Class 1 to 5</h3><p className="text-xs text-gray-400 mt-0.5">Click any bar to view that class+section</p></div>
          <div className="flex items-center gap-4 text-xs text-gray-500">
            {[["#3b82f6","Sec A"],["#10b981","Sec B"],["#fb923c","Sec C"]].map(([col,lbl]) => (
              <span key={lbl} className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm inline-block" style={{backgroundColor:col as string}} />{lbl}</span>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <div className="flex items-end mt-5 min-w-[640px]" style={{height:"240px"}}>
            {sectionData.map((d,idx) => (
              <div key={d.class} className="flex flex-col items-center" style={{flex:1,marginRight:idx<sectionData.length-1?"8px":"0"}}>
                <div className="w-full flex items-end justify-center gap-[2px]" style={{height:"200px"}}>
                  {([{val:d.A,col:"#3b82f6",sec:"A"},{val:d.B,col:"#10b981",sec:"B"},{val:d.C,col:"#fb923c",sec:"C"}]).map(({val,col,sec}) => (
                    <div key={sec} className="flex-1 flex flex-col items-center justify-end" style={{height:"200px"}}>
                      {val>0 && <span className="text-[9px] font-bold mb-0.5 whitespace-nowrap" style={{color:col}}>{val}</span>}
                      <div className="w-full rounded-t cursor-pointer hover:opacity-80 transition-opacity"
                        style={{height:`${val===0?3:Math.max(6,(val/maxSec)*170)}px`,backgroundColor:col,opacity:val===0?0.15:1}}
                        onClick={() => val>0 && push({page:"student-list",title:`Class ${d.classId} – Section ${sec}`,list:filteredStudents.filter(s=>s.class===d.classId&&s.section===sec)})} />
                    </div>
                  ))}
                </div>
                <span className="text-[10px] text-gray-400 mt-1.5 whitespace-nowrap">{d.class}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* BBS/LKG/UKG */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {bbsLkgUkg.map(b => (
          <button key={b.class} onClick={() => push({page:"student-list",title:`${b.class} Students`,list:filteredStudents.filter(s=>s.class===b.class)})}
            className="min-w-0 bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex items-center gap-3 hover:border-pink-200 hover:shadow-md transition-all">
            <div className="w-9 h-9 bg-pink-100 rounded-xl flex items-center justify-center flex-shrink-0"><GraduationCap className="w-[18px] h-[18px] text-pink-600" /></div>
            <div className="min-w-0"><p className="text-2xl font-black text-gray-800 leading-none">{b.count}</p><p className="text-xs text-gray-500 font-semibold truncate">{b.name}</p></div>
          </button>
        ))}
      </div>

      {/* Transport */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <p className="text-xs font-black text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5" /> Transport Overview</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-center">
          <div className="min-w-0"><p className="text-2xl font-black text-gray-800">{routes.length}</p><p className="text-xs text-gray-500 mt-1">Total Routes</p></div>
          <div className="min-w-0"><p className="text-2xl font-black text-blue-700">{filteredStudents.filter(s=>s.hasTransport).length}</p><p className="text-xs text-gray-500 mt-1">Transport Students</p></div>
          <div className="min-w-0"><p className="text-2xl font-black text-emerald-700">{filteredStaffs.filter(s=>s.role==="Driver").length}</p><p className="text-xs text-gray-500 mt-1">Drivers</p></div>
        </div>
      </div>
    </div>
  );
}
