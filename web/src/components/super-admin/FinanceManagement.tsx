"use client";
import { fmtLocalDateTime } from "@/lib/timestamps";
import { formatTime12 } from "@/lib/time12";
import { academicYearStart, ACADEMIC_YEAR, schoolDate } from "@/config/school.config";
import { TimeInput12 } from "@/components/shared/TimeInput12";
import { useState, useMemo, useEffect, useRef } from "react";
import { scrollToResult } from "@/lib/scrollToResult";
import { realAccountants, accountantOptions, matchesAccountant } from "@/lib/accountantNames";
import {
  IndianRupee, TrendingUp, TrendingDown, Download,
  Eye, X, Plus, Pencil, History, ShieldCheck, CheckCircle, Search, Clock, User2,
  CreditCard, AlertCircle, ChevronDown, Filter,
  ArrowUpRight, ArrowDownRight, Receipt,
  Banknote, BarChart3, PieChartIcon, BookOpen, Building2,
  GraduationCap, Users, UserRound,
} from "lucide-react";
import {
  AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { ExpenseReminders } from "@/components/super-admin/ExpenseReminders";
import { useSchoolData, FeeCollection, ExpenditureRecord, ClassItem, calcStudentTotalFee } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { generateFeeReceiptPDF, formatStudentAddress } from "@/lib/feeReceiptPdf";

// ── Constants ──────────────────────────────────────────────────────────────────
const PIE_COLORS  = ["#6366f1","#10b981","#f59e0b","#ef4444","#8b5cf6","#ec4899","#14b8a6","#f97316"];

// ── Helpers ────────────────────────────────────────────────────────────────────
export const fmt  = (n: number) => "₹" + n.toLocaleString("en-IN");
export const fmtL = (n: number) => fmt(n);
// Currency inputs: digits only, no decimal point, max 12 digits.
const filterAmount = (v: string) => v.replace(/[^0-9]/g,"").slice(0,12);
const fmtDate = (d: string) => {
  if (!d) return "";
  const [y, m, day] = d.split("-");
  const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${day} ${M[+m-1]} ${y}`;
};

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
  const a   = document.createElement("a");
  a.href     = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
  a.download = filename;
  a.click();
}

function computeNetFee(s: any): number {
  return calcStudentTotalFee(s);
}

function getPeriodRange(period: string, from?: string, to?: string) {
  const today = new Date();
  const t = schoolDate(today);
  if (period === "today")  return { start: t, end: t };
  if (period === "week")   { const w = new Date(today); w.setDate(today.getDate()-6); return { start: schoolDate(w), end: t }; }
  if (period === "month")  { const m = new Date(today.getFullYear(), today.getMonth(), 1); return { start: schoolDate(m), end: t }; }
  if (period === "year")   { const y = new Date(today.getFullYear(), 0, 1); return { start: schoolDate(y), end: t }; }
  if (period === "custom") return { start: from||t, end: to||t };
  return { start: t, end: t };
}
function inRange(date: string, start: string, end: string) { return date >= start && date <= end; }

// ── ModeTag ────────────────────────────────────────────────────────────────────
function ModeTag({ mode }: { mode: string }) {
  const c: Record<string,string> = {
    Cash:"bg-green-100 text-green-700", Online:"bg-blue-100 text-blue-700",
    DD:"bg-yellow-100 text-yellow-700", Cheque:"bg-purple-100 text-purple-700",
    "Bank Transfer":"bg-indigo-100 text-indigo-700", UPI:"bg-teal-100 text-teal-700",
  };
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${c[mode]||"bg-gray-100 text-gray-600"}`}>{mode}</span>;
}

// ── StatCard ───────────────────────────────────────────────────────────────────
function StatCard({ title, value, prevValue, prevLabel, curLabel, sub, icon: Icon, color, onClick, clickLabel }: {
  title:string; value:string; prevValue?:string; prevLabel?:string; curLabel?:string;
  sub?:string; icon:React.ElementType; color:string; onClick?:()=>void; clickLabel?:string;
}) {
  return (
    <div className={`bg-white rounded-xl shadow-sm border border-gray-100 p-4 min-w-0 ${onClick?"cursor-pointer hover:shadow-md transition-all hover:border-blue-200":""}`} onClick={onClick}>
      <div className="flex items-start justify-between mb-2">
        <div className={`p-2 rounded-lg ${color}`}><Icon className="w-5 h-5"/></div>
        {clickLabel && <span className="text-xs text-blue-500 font-medium flex items-center gap-1"><Eye className="w-3 h-3"/> {clickLabel}</span>}
      </div>
      <p className="text-gray-500 text-xs mt-2 mb-0.5">{title}</p>
      {prevValue !== undefined ? (
        <div className="space-y-1">
          <div><p className="text-[10px] text-gray-400 uppercase">{curLabel||"Current Year"}</p><p className="text-xl sm:text-2xl font-black text-gray-800 break-words">{value}</p></div>
          <div><p className="text-[10px] text-amber-500 uppercase">{prevLabel||"Prev Year Dues"}</p><p className="text-base font-bold text-amber-600 break-words">{prevValue}</p></div>
        </div>
      ) : <p className="text-xl sm:text-2xl font-black text-gray-800 break-words">{value}</p>}
      {sub && <p className="text-xs text-gray-400 mt-0.5 break-words">{sub}</p>}
    </div>
  );
}

// ── CollectionDetailModal ──────────────────────────────────────────────────────
function CollectionDetailModal({ col, onClose }: { col: FeeCollection; onClose: ()=>void }) {
  const { students } = useSchoolData();
  const student = students.find(s => s.id === col.studentId);
  const breakdown = [
    { label:"Tuition Fee",       val: col.fbTuitionFee||0 },
    { label:"Application Fee",   val: col.fbApplicationFee||0 },
    { label:"Admission Fee",     val: col.fbAdmissionFee||0 },
    { label:"Sports Fee",        val: col.fbSportsFee||0 },
    { label:"Examination Fee",   val: col.fbExaminationFee||0 },
    { label:"Uniform Fee",       val: col.fbUniformFee||0 },
    { label:"Cultural Activities", val: col.fbCulturalActivitiesFee||0 },
    { label:"Annual Day",        val: col.fbAnnualDayFee||0 },
    { label:"Books Fee",         val: col.fbBooksFee||0 },
    { label:"Van/Transport Fee", val: col.fbVanFee||0 },
    { label:"Hostel Fee",        val: col.fbHostelFee||0 },
    { label:"Development Fee",   val: col.fbDevelopmentFee||0 },
    { label:"Previous Yr Dues",  val: col.fbPreviousYearPending||0 },
    { label:"Other",             val: col.fbOther||0 },
  ].filter(x => x.val > 0);
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-2xl">
          <div><h2 className="text-lg font-black text-gray-800 flex items-center gap-2"><Receipt className="w-5 h-5 text-blue-600"/> Fee Collection Receipt</h2><p className="text-xs text-gray-400">{col.receiptNo}</p></div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-500"/></button>
        </div>
        <div className="p-6 space-y-4">
          <div className="bg-blue-50 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-blue-600 uppercase tracking-wide mb-3">Student Information</h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><p className="text-gray-500 text-xs">Name</p><p className="font-semibold text-gray-800">{col.studentName}</p></div>
              <div><p className="text-gray-500 text-xs">Roll No</p><p className="font-semibold text-gray-800">{col.rollNo}</p></div>
              <div><p className="text-gray-500 text-xs">Class / Section</p><p className="font-semibold text-gray-800">Class {col.class} – {col.section}</p></div>
              {col.admissionNumber && <div><p className="text-gray-500 text-xs">Adm No</p><p className="font-semibold text-gray-800">{col.admissionNumber}</p></div>}
              {student && <div><p className="text-gray-500 text-xs">Father</p><p className="font-semibold text-gray-800">{student.fatherName}</p></div>}
            </div>
          </div>
          <div className="bg-green-50 rounded-xl p-4">
            <h3 className="text-xs font-semibold text-green-600 uppercase tracking-wide mb-3">Payment Details</h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><p className="text-gray-500 text-xs">Date</p><p className="font-semibold text-gray-800">{fmtDate(col.date)}</p></div>
              <div><p className="text-gray-500 text-xs">Time</p><p className="font-semibold text-gray-800">{formatTime12(col.time)}</p></div>
              <div><p className="text-gray-500 text-xs">Mode</p><ModeTag mode={col.paymentMode}/></div>
              <div><p className="text-gray-500 text-xs">Collected By</p><p className="font-semibold text-gray-800">{col.collectedBy}</p></div>
            </div>
          </div>
          {breakdown.length > 0 && (
            <div className="bg-gray-50 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-3">Fee Breakdown</h3>
              <div className="space-y-2">
                {breakdown.map(b => (
                  <div key={b.label} className="flex justify-between text-sm">
                    <span className="text-gray-600">{b.label}</span>
                    <span className="font-semibold text-gray-800">{fmt(b.val)}</span>
                  </div>
                ))}
                <div className="border-t border-gray-200 pt-2 flex justify-between">
                  <span className="font-bold text-gray-800">Total Collected</span>
                  <span className="font-black text-green-700 text-lg">{fmt(col.amount)}</span>
                </div>
              </div>
            </div>
          )}
          {student && (() => {
            const total = computeNetFee(student);
            const paid = student.feesPaid;
            const pending = total - paid;
            return (
              <div className={`rounded-xl p-4 ${pending>0?"bg-orange-50 border border-orange-200":"bg-green-50 border border-green-200"}`}>
                <h3 className={`text-xs font-semibold uppercase tracking-wide mb-3 ${pending>0?"text-orange-600":"text-green-600"}`}>Overall Fee Status</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 text-sm">
                  <div className="min-w-0 text-center"><p className="text-gray-500 text-xs">Total Fee</p><p className="font-bold text-gray-800 break-words">{fmtL(total)}</p></div>
                  <div className="min-w-0 text-center"><p className="text-gray-500 text-xs">Paid</p><p className="font-bold text-green-700 break-words">{fmtL(paid)}</p></div>
                  <div className="min-w-0 text-center"><p className="text-gray-500 text-xs">Pending</p><p className={`font-bold break-words ${pending>0?"text-orange-700":"text-green-700"}`}>{fmtL(Math.abs(pending))}</p></div>
                </div>
              </div>
            );
          })()}
          {col.remarks && <div className="bg-yellow-50 rounded-xl p-3"><p className="text-xs text-yellow-700 font-semibold">Remarks</p><p className="text-sm text-gray-700 mt-1">{col.remarks}</p></div>}
          <button
            onClick={() => generateFeeReceiptPDF({
              school: col.school, receiptNo: col.receiptNo, date: col.date,
              studentName: col.studentName, class: col.class, section: col.section,
              fatherName: student?.fatherName ?? "", mobile: student?.fatherPhone ?? "",
              address: student ? formatStudentAddress(student) : "",
              items: breakdown.map(b => ({ label: b.label, amount: b.val })),
              total: col.amount, paymentMode: col.paymentMode, receivedBy: col.collectedBy,
            })}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white py-2.5 rounded-xl hover:bg-blue-700 font-semibold text-sm">
            <Download className="w-4 h-4"/> Download Receipt
          </button>
        </div>
      </div>
    </div>
  );
}

// ── ExpenditureHistoryModal ──────────────────────────────────────────────────────
function ExpenditureHistoryModal({ record, onClose }: { record: ExpenditureRecord; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-2xl">
          <div><h2 className="text-lg font-black text-gray-800 flex items-center gap-2"><History className="w-5 h-5 text-blue-600"/> Edit History</h2><p className="text-xs text-gray-400">{record.description}</p></div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-500"/></button>
        </div>
        <div className="p-6 space-y-2">
          {[...record.editHistory].reverse().map((h,i) => (
            <div key={i} className="bg-blue-50 border border-blue-100 rounded-lg p-3">
              <div className="flex justify-between mb-1"><span className="text-xs font-semibold text-blue-700">{h.editedBy}</span><span className="text-xs text-gray-400">{fmtLocalDateTime(h.timestamp)}</span></div>
              <p className="text-xs text-gray-700">{h.changes}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── ExpenditureEditModal ─────────────────────────────────────────────────────────
function ExpenditureEditModal({ record, onSave, onClose }: {
  record: ExpenditureRecord;
  onSave: (id: number, data: Partial<ExpenditureRecord>, changes: string) => void;
  onClose: () => void;
}) {
  const { expenditureCategories, expensePaymentModes, currentUser } = useSchoolData();
  const confirm = useConfirm();
  const [form, setForm] = useState({
    date: record.date, time: record.time, description: record.description, category: record.category,
    amount: String(record.amount), paidTo: record.paidTo||"", paymentMode: record.paymentMode,
    receiptNo: record.receiptNo||"", remarks: record.remarks||"",
  });
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState(false);

  const handleSave = async () => {
    if (!form.description.trim()) return;
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt<=0) return;
    if (!reason.trim()) { setReasonError(true); return; }
    if (!(await confirm("Save changes to this expenditure record?"))) return;

    const ch: string[] = [];
    if (form.date !== record.date) ch.push(`Date: ${fmtDate(record.date)} → ${fmtDate(form.date)}`);
    if (form.time !== record.time) ch.push(`Time: ${formatTime12(record.time)} → ${formatTime12(form.time)}`);
    if (form.description.trim() !== record.description) ch.push(`Description: "${record.description}" → "${form.description.trim()}"`);
    if (form.category !== record.category) ch.push(`Category: "${record.category}" → "${form.category}"`);
    if (amt !== record.amount) ch.push(`Amount: ${fmt(record.amount)} → ${fmt(amt)}`);
    if ((form.paidTo||"") !== (record.paidTo||"")) ch.push(`Paid To: "${record.paidTo||"—"}" → "${form.paidTo||"—"}"`);
    if (form.paymentMode !== record.paymentMode) ch.push(`Mode: ${record.paymentMode} → ${form.paymentMode}`);
    if ((form.receiptNo||"") !== (record.receiptNo||"")) ch.push(`Receipt No: "${record.receiptNo||"—"}" → "${form.receiptNo||"—"}"`);
    if ((form.remarks||"") !== (record.remarks||"")) ch.push(`Remarks: "${record.remarks||"—"}" → "${form.remarks||"—"}"`);
    const changes = `${ch.join("; ") || "Expenditure details updated"} — Reason: ${reason.trim()}`;

    onSave(record.id, {
      date: form.date, time: form.time, description: form.description.trim(), category: form.category,
      amount: amt, paidTo: form.paidTo||undefined, paymentMode: form.paymentMode,
      receiptNo: form.receiptNo||undefined, remarks: form.remarks||undefined,
    }, changes);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-2xl">
          <div><h2 className="text-lg font-black text-gray-800 flex items-center gap-2"><Pencil className="w-5 h-5 text-blue-600"/> Edit Expenditure</h2><p className="text-xs text-gray-400">Originally added by {record.addedBy}</p></div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-500"/></button>
        </div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Date *</label><input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"/></div>
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Time</label><TimeInput12 label="Time" value={form.time} onChange={v=>setForm(f=>({...f,time:v}))} /></div>
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Category *</label><select value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none bg-white">{expenditureCategories.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
            <div className="sm:col-span-2"><label className="block text-xs font-medium text-gray-500 mb-1">Description *</label><input value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"/></div>
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Amount (₹) *</label><input type="text" inputMode="numeric" value={form.amount} onChange={e=>setForm(f=>({...f,amount:filterAmount(e.target.value)}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"/></div>
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Paid To</label><input value={form.paidTo} onChange={e=>setForm(f=>({...f,paidTo:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"/></div>
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Payment Mode</label><select value={form.paymentMode} onChange={e=>setForm(f=>({...f,paymentMode:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none bg-white">{expensePaymentModes.map(m=><option key={m} value={m}>{m}</option>)}</select></div>
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Receipt No</label><input value={form.receiptNo} onChange={e=>setForm(f=>({...f,receiptNo:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"/></div>
            <div className="sm:col-span-2 lg:col-span-1"><label className="block text-xs font-medium text-gray-500 mb-1">Remarks</label><input value={form.remarks} onChange={e=>setForm(f=>({...f,remarks:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"/></div>
          </div>

          <div className={`bg-amber-50 border ${reasonError?"border-red-400":"border-amber-200"} rounded-xl p-4`}>
            <label className="text-xs font-black text-amber-700 mb-2 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5"/> Reason for Editing <span className="text-red-500">*</span> (mandatory)</label>
            <input value={reason} onChange={e=>{setReason(e.target.value);setReasonError(false);}} placeholder="e.g. Amount correction, wrong category selected…"
              className={`w-full px-3 py-2 text-sm border ${reasonError?"border-red-400 bg-red-50":"border-amber-300"} rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400`} />
            {reasonError && <p className="text-red-500 text-xs mt-1">⚠ Reason is required before saving.</p>}
            <p className="text-amber-600 text-xs mt-1.5">Edited by: <strong>{currentUser.name}</strong> · {new Date().toLocaleString("en-IN")}</p>
          </div>

          <div className="flex items-center gap-3">
            <button onClick={handleSave} className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2.5 rounded-xl hover:bg-blue-700 font-semibold text-sm shadow-sm"><Pencil className="w-4 h-4"/> Save Changes</button>
            <button onClick={onClose} className="px-6 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 font-semibold text-sm">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── OverviewTab ────────────────────────────────────────────────────────────────
function OverviewTab({ cols, exps, students, teachers, staffs, hideSalarySection }: {
  cols: FeeCollection[]; exps: ExpenditureRecord[];
  students: any[]; teachers: any[]; staffs: any[];
  hideSalarySection?: boolean;
}) {
  const feeStats = useMemo(() => {
    const totalFee  = students.reduce((sum,s) => sum+computeNetFee(s), 0);
    const collected = students.reduce((sum,s) => sum+(s.feesPaid||0), 0);
    const pending   = Math.max(0, totalFee-collected);
    const pct       = totalFee > 0 ? (collected/totalFee)*100 : 0;
    return { count:students.length, totalFee, collected, pending, pct, receipts:cols.length };
  }, [students, cols]);

  const teacherSalaryMonthly = useMemo(() => teachers.reduce((s,t)=>s+(t.salary||0),0), [teachers]);
  const staffSalaryMonthly   = useMemo(() => staffs.reduce((s,st)=>s+(st.salary||0),0), [staffs]);
  const totalSalaryMonthly   = teacherSalaryMonthly + staffSalaryMonthly;
  const totalSalaryAnnual    = totalSalaryMonthly * 12;

  const dailyTrend = useMemo(() => {
    const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return Array.from({length:14},(_,i)=>{
      const d = new Date(); d.setDate(d.getDate()-(13-i));
      const ds = schoolDate(d);
      return { date:ds, label:`${d.getDate()} ${M[d.getMonth()]}`,
        collection:  cols.filter(c=>c.date===ds).reduce((s,c)=>s+c.amount,0),
        expenditure: exps.filter(e=>e.date===ds).reduce((s,e)=>s+e.amount,0) };
    });
  }, [cols, exps]);

  const modeData = useMemo(() => {
    const map: Record<string,number> = {};
    cols.forEach(c => { map[c.paymentMode]=(map[c.paymentMode]||0)+c.amount; });
    return Object.entries(map).map(([name,value],idx)=>({id:`mode-${idx}-${name}`,name:name||"Unknown",value}));
  }, [cols]);

  const accData = useMemo(() => {
    const map: Record<string,{collections:number;amount:number;cash:number;online:number;dd:number;cheque:number}> = {};
    cols.forEach(c => {
      if (!map[c.collectedBy]) map[c.collectedBy]={collections:0,amount:0,cash:0,online:0,dd:0,cheque:0};
      map[c.collectedBy].collections++;
      map[c.collectedBy].amount+=c.amount;
      if (c.paymentMode==="Cash")   map[c.collectedBy].cash+=c.amount;
      if (c.paymentMode==="Online") map[c.collectedBy].online+=c.amount;
      if (c.paymentMode==="DD")     map[c.collectedBy].dd+=c.amount;
      if (c.paymentMode==="Cheque") map[c.collectedBy].cheque+=c.amount;
    });
    return Object.entries(map).map(([name,d])=>({name,...d})).sort((a,b)=>b.amount-a.amount);
  }, [cols]);

  const classData = useMemo(() => {
    const map: Record<string,{students:number;total:number;paid:number}> = {};
    students.forEach(s => {
      if (!map[s.class]) map[s.class]={students:0,total:0,paid:0};
      map[s.class].students++; map[s.class].total+=computeNetFee(s); map[s.class].paid+=(s.feesPaid||0);
    });
    const order=["BBS","LKG","UKG","1","2","3","4","5"];
    return order.filter(c=>map[c]).map(c=>({class:`Cls ${c}`,...map[c],pending:Math.max(0,map[c].total-map[c].paid)}));
  }, [students]);

  const totCol = cols.reduce((s,c)=>s+c.amount,0);
  const totExp = exps.reduce((s,e)=>s+e.amount,0);

  return (
    <div className="space-y-6">
      {/* Fee Status */}
      <div>
        <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2"><Building2 className="w-4 h-4 text-blue-500"/> Fee Status Overview (All Students)</h3>
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-5">
            <p className="text-xs text-gray-500 mb-3">{feeStats.count} students</p>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[["Total Fee",fmtL(feeStats.totalFee),"text-blue-700"],["Collected",fmtL(feeStats.collected),"text-green-700"],["Pending",fmtL(feeStats.pending),"text-orange-700"]].map(([l,v,c])=>(
                <div key={l} className="min-w-0 text-center bg-white/60 rounded-lg p-2"><p className="text-xs text-gray-500">{l}</p><p className={`font-black text-sm break-words ${c}`}>{v}</p></div>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-gray-500"><span>Recovery Rate</span><span className={`font-semibold ${feeStats.pct>=80?"text-green-600":feeStats.pct>=50?"text-yellow-600":"text-red-600"}`}>{feeStats.pct.toFixed(1)}%</span></div>
              <div className="w-full bg-white/70 rounded-full h-2"><div className="h-2 rounded-full bg-green-500" style={{width:`${Math.min(100,feeStats.pct)}%`}}/></div>
              <p className="text-xs text-gray-400">{feeStats.receipts} receipts issued in selected period</p>
            </div>
          </div>
        </div>
      </div>

      {/* Accountant-wise */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><User2 className="w-4 h-4 text-green-500"/> Accountant-wise Collection (Selected Period)</h3>
        {accData.length===0 ? <p className="text-center text-gray-400 py-8 text-sm">No collection data for this period</p> : (
          <div className="space-y-3">
            {accData.map((a,i)=>(
              <div key={a.name} className="p-4 bg-gray-50 rounded-xl">
                <div className="flex justify-between items-start mb-2 flex-wrap gap-2">
                  <div><p className="font-bold text-gray-800">{a.name}</p><p className="text-xs text-gray-400">{a.collections} transactions · {totCol>0?((a.amount/totCol)*100).toFixed(1):0}% of total</p></div>
                  <p className="font-black text-blue-700 text-lg">{fmtL(a.amount)}</p>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2 mb-2"><div className="h-2 rounded-full" style={{width:`${totCol>0?(a.amount/totCol)*100:0}%`,backgroundColor:PIE_COLORS[i%PIE_COLORS.length]}}/></div>
                <div className="grid grid-cols-4 gap-2 text-xs">
                  {[["Cash",a.cash,"bg-green-50","text-green-700"],["Online",a.online,"bg-blue-50","text-blue-700"],["DD",a.dd,"bg-yellow-50","text-yellow-700"],["Cheque",a.cheque,"bg-purple-50","text-purple-700"]].map(([l,v,bg,c])=>(
                    <div key={l} className={`text-center ${bg} rounded p-1.5`}><p className="text-gray-400">{l}</p><p className={`font-semibold ${c}`}>{fmtL(v as number)}</p></div>
                  ))}
                </div>
              </div>
            ))}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex justify-between items-center"><span className="font-bold text-blue-800">Total (All Accountants)</span><span className="font-black text-blue-900 text-xl">{fmt(totCol)}</span></div>
          </div>
        )}
      </div>

      {/* Daily Trend */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-blue-500"/> Daily Collection vs Expenditure (Last 14 Days)</h3>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={dailyTrend} margin={{top:5,right:10,bottom:5,left:10}}>
            <defs>
              <linearGradient id="fm-cg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/><stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/></linearGradient>
              <linearGradient id="fm-eg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/><stop offset="95%" stopColor="#ef4444" stopOpacity={0}/></linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis dataKey="label" tick={{fontSize:10}} tickLine={false}/>
            <YAxis tickFormatter={v=>fmt(v)} tick={{fontSize:10}} tickLine={false} axisLine={false}/>
            <Tooltip formatter={(v:any,n:any)=>[fmt(Number(v)||0),n==="collection"?"Collection":"Expenditure"]}/>
            <Legend iconType="circle" iconSize={8}/>
            <Area type="monotone" dataKey="collection" stroke="#3b82f6" fill="url(#fm-cg)" strokeWidth={2} name="Collection"/>
            <Area type="monotone" dataKey="expenditure" stroke="#ef4444" fill="url(#fm-eg)" strokeWidth={2} name="Expenditure"/>
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Mode Distribution */}
        <div className={`bg-white rounded-xl shadow-sm border border-gray-100 p-5 ${hideSalarySection?"lg:col-span-2":""}`}>
          <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><PieChartIcon className="w-4 h-4 text-purple-500"/> Collection by Payment Mode</h3>
          {modeData.length>0 ? (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={modeData} cx="50%" cy="50%" outerRadius={70} dataKey="value" nameKey="name">
                    {modeData.map((entry,index)=><Cell key={`c-${entry.id}`} fill={PIE_COLORS[index%PIE_COLORS.length]}/>)}
                  </Pie>
                  <Tooltip formatter={(v:any)=>[fmt(Number(v)||0),"Amount"]}/>
                  <Legend/>
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 space-y-1.5">
                {modeData.map((d,i)=>(
                  <div key={d.name} className="flex justify-between items-center text-sm py-0.5">
                    <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor:PIE_COLORS[i%PIE_COLORS.length]}}/><span className="text-gray-600">{d.name}</span></div>
                    <span className="font-semibold text-gray-800">{fmt(d.value)} ({totCol>0?((d.value/totCol)*100).toFixed(1):0}%)</span>
                  </div>
                ))}
              </div>
            </>
          ) : <p className="text-center text-gray-400 py-16 text-sm">No collection data</p>}
        </div>

        {/* Salary Overview */}
        {!hideSalarySection && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><IndianRupee className="w-4 h-4 text-rose-500"/> Monthly Salary Bill (Calculated)</h3>
            <div className="space-y-3">
              {[
                {icon:GraduationCap,label:"Teacher Salaries",sub:`${teachers.length} teachers`,val:teacherSalaryMonthly,bg:"bg-blue-50",ic:"text-blue-600",txt:"text-blue-700"},
                {icon:UserRound,    label:"Staff Salaries",  sub:`${staffs.length} staff members`,val:staffSalaryMonthly, bg:"bg-teal-50", ic:"text-teal-600",txt:"text-teal-700"},
              ].map(({icon:Icon,label,sub,val,bg,ic,txt})=>(
                <div key={label} className={`flex justify-between items-center p-3 ${bg} rounded-xl`}>
                  <div className="flex items-center gap-2"><Icon className={`w-4 h-4 ${ic}`}/><div><p className="font-semibold text-gray-800 text-sm">{label}</p><p className="text-xs text-gray-400">{sub}</p></div></div>
                  <p className={`font-black ${txt}`}>{fmt(val)}</p>
                </div>
              ))}
              <div className="border-t border-gray-200 pt-3">
                <div className="flex justify-between items-center p-3 bg-rose-50 rounded-xl">
                  <div><p className="font-bold text-gray-800">Total Monthly Bill</p><p className="text-xs text-gray-400">Annual: {fmtL(totalSalaryAnnual)}</p></div>
                  <p className="font-black text-rose-700 text-xl">{fmt(totalSalaryMonthly)}</p>
                </div>
              </div>
              <div className="bg-gray-50 rounded-xl p-3 text-xs text-gray-500">
                {[["Period Collection",totCol,"text-green-700"],["Period Expenditure",totExp,"text-red-600"]].map(([l,v,c])=>(
                  <div key={l as string} className="flex justify-between mb-1"><span>{l}</span><span className={`font-semibold ${c}`}>{fmt(v as number)}</span></div>
                ))}
                <div className="flex justify-between font-bold border-t border-gray-200 pt-1 mt-1">
                  <span>Net Balance</span><span className={totCol-totExp>=0?"text-green-700":"text-red-600"}>{fmt(totCol-totExp)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Class-wise */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><BookOpen className="w-4 h-4 text-indigo-500"/> Class-wise Fee Collection Status</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead><tr className="bg-gray-50">{["Class","Students","Total Fee","Collected","Pending","Recovery %"].map(h=><th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-50">
              {classData.map(row=>{
                const pct=row.total>0?(row.paid/row.total)*100:0;
                return (
                  <tr key={row.class} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-semibold text-gray-700">{row.class}</td>
                    <td className="px-3 py-2 text-gray-600">{row.students}</td>
                    <td className="px-3 py-2 text-gray-800">{fmtL(row.total)}</td>
                    <td className="px-3 py-2 text-green-700 font-semibold">{fmtL(row.paid)}</td>
                    <td className="px-3 py-2 text-orange-600 font-semibold">{fmtL(row.pending)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-1.5"><div className="h-1.5 rounded-full bg-green-500" style={{width:`${Math.min(100,pct)}%`}}/></div>
                        <span className={`text-xs font-semibold ${pct>=80?"text-green-600":pct>=50?"text-yellow-600":"text-red-600"}`}>{pct.toFixed(0)}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-blue-50 border-t-2 border-blue-200">
                <td className="px-3 py-2 font-bold text-gray-700">Totals</td>
                <td className="px-3 py-2 font-bold">{classData.reduce((s,r)=>s+r.students,0)}</td>
                <td className="px-3 py-2 font-bold">{fmtL(classData.reduce((s,r)=>s+r.total,0))}</td>
                <td className="px-3 py-2 font-bold text-green-700">{fmtL(classData.reduce((s,r)=>s+r.paid,0))}</td>
                <td className="px-3 py-2 font-bold text-orange-600">{fmtL(classData.reduce((s,r)=>s+r.pending,0))}</td>
                <td/>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── CollectionsTab ─────────────────────────────────────────────────────────────
function CollectionsTab({ cols, allCols, period, accountant, fixedAccountant, classList, feePaymentModes }: {
  cols: FeeCollection[]; allCols: FeeCollection[]; period: string; accountant: string; fixedAccountant?: string; classList: ClassItem[]; feePaymentModes: string[];
}) {
  const CLASSES_ALL = ["All", ...classList.map(c => c.id)];
  const MODES_ALL   = ["All", ...feePaymentModes];
  const [search,         setSearch]         = useState("");
  const [filterClass,    setFilterClass]    = useState("All");
  const [filterSection,  setFilterSection]  = useState("All");
  const [filterMode,     setFilterMode]     = useState("All");
  const [selectedCol,    setSelectedCol]    = useState<FeeCollection|null>(null);
  const [expandedDateCur,  setExpandedDateCur]  = useState<string|null>(null);
  const [expandedDatePrev, setExpandedDatePrev] = useState<string|null>(null);

  const today = schoolDate();

  const filtered = useMemo(() => cols.filter(c =>
    (filterClass==="All"||c.class===filterClass)&&(filterSection==="All"||c.section===filterSection)&&
    (filterMode==="All"||c.paymentMode===filterMode)&&
    (search===""||c.studentName.toLowerCase().includes(search.toLowerCase())||c.rollNo.includes(search)||c.receiptNo.toLowerCase().includes(search.toLowerCase()))
  ), [cols, filterClass, filterSection, filterMode, search]);

  const currentFiltered  = useMemo(() => filtered.filter(c => (c.fbPreviousYearPending||0) === 0), [filtered]);
  const prevYearFiltered = useMemo(() => filtered.filter(c => (c.fbPreviousYearPending||0) > 0),  [filtered]);
  const groupedCurrent = useMemo(() => {
    const map: Record<string,FeeCollection[]> = {};
    [...currentFiltered].sort((a,b)=>b.date.localeCompare(a.date)).forEach(c=>{ if (!map[c.date]) map[c.date]=[]; map[c.date].push(c); });
    return Object.entries(map).sort(([a],[b])=>b.localeCompare(a));
  }, [currentFiltered]);
  const groupedPrevYear = useMemo(() => {
    const map: Record<string,FeeCollection[]> = {};
    [...prevYearFiltered].sort((a,b)=>b.date.localeCompare(a.date)).forEach(c=>{ if (!map[c.date]) map[c.date]=[]; map[c.date].push(c); });
    return Object.entries(map).sort(([a],[b])=>b.localeCompare(a));
  }, [prevYearFiltered]);

  const todayByAccountant = useMemo(() => {
    const todayCols = allCols.filter(c=>c.date===today&&(accountant==="All"||c.collectedBy===accountant));
    const map: Record<string,{count:number;amount:number}> = {};
    todayCols.forEach(c=>{
      if (!map[c.collectedBy]) map[c.collectedBy]={count:0,amount:0};
      map[c.collectedBy].count++; map[c.collectedBy].amount+=c.amount;
    });
    return Object.entries(map);
  }, [allCols, today, accountant]);

  const sectionOpts = filterClass==="All"?["All"]:["All", ...(classList.find(c=>c.id===filterClass)?.sections ?? [])];

  const handleDownload = () => {
    downloadCSV(`fee-collections-${period}.csv`,
      ["Receipt No","Date","Time","Student","Roll No","Class","Section","Amount","Mode","Collected By"],
      filtered.map(c=>[c.receiptNo,c.date,formatTime12(c.time),c.studentName,c.rollNo,`Class ${c.class}`,c.section,c.amount,c.paymentMode,c.collectedBy])
    );
  };

  return (
    <div className="space-y-5">
      {/* Today's accountant summary */}
      {todayByAccountant.length>0 && (
        <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl p-5 text-white">
          <h3 className="font-bold mb-3 flex items-center gap-2"><Clock className="w-4 h-4"/> Today&apos;s Collection — Accountant Wise</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayByAccountant.map(([name,d])=>(
              <div key={name} className="bg-white/20 rounded-lg p-3">
                <p className="text-xs text-blue-100">{name}</p>
                <p className="text-xl font-black">{fmt(d.amount)}</p>
                <p className="text-xs text-blue-200">{d.count} collection{d.count!==1?"s":""}</p>
              </div>
            ))}
            <div className="bg-white/30 rounded-lg p-3">
              <p className="text-xs text-blue-100">Grand Total</p>
              <p className="text-xl font-black">{fmt(todayByAccountant.reduce((s,[,d])=>s+d.amount,0))}</p>
              <p className="text-xs text-blue-200">{todayByAccountant.reduce((s,[,d])=>s+d.count,0)} total collections</p>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
        <div className="flex flex-wrap gap-3 items-center justify-between mb-3">
          <h3 className="font-bold text-gray-800 flex items-center gap-2"><Filter className="w-4 h-4"/> Filter Collections</h3>
          <button onClick={handleDownload} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-semibold">
            <Download className="w-4 h-4"/> CSV
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="col-span-2 sm:col-span-1 relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"/>
            <input placeholder="Search student / receipt…" value={search} onChange={e=>setSearch(e.target.value)} className="w-full pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"/>
          </div>
          <select value={filterClass} onChange={e=>{setFilterClass(e.target.value);setFilterSection("All");}} className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400">
            {CLASSES_ALL.map(c=><option key={c} value={c}>{c==="All"?"All Classes":`Class ${c}`}</option>)}
          </select>
          <select value={filterSection} onChange={e=>setFilterSection(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400">
            {sectionOpts.map(s=><option key={s} value={s}>{s==="All"?"All Sections":s}</option>)}
          </select>
          <select value={filterMode} onChange={e=>setFilterMode(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400">
            {MODES_ALL.map(m=><option key={m} value={m}>{m==="All"?"All Modes":m}</option>)}
          </select>
        </div>
        <p className="text-xs text-gray-400 mt-2">{filtered.length} records · Collection: {fmt(currentFiltered.reduce((s,c)=>s+c.amount,0))} · Prev Year: {fmt(prevYearFiltered.reduce((s,c)=>s+c.amount,0))}</p>
      </div>

      {/* ── Section 1: Current Year Collections ── */}
      <div>
        <div className="flex items-center gap-3 mb-3">
          <Receipt className="w-4 h-4 text-green-600"/>
          <h3 className="font-bold text-gray-800">Collection</h3>
          <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">
            {currentFiltered.length} records · {fmt(currentFiltered.reduce((s,c)=>s+c.amount,0))}
          </span>
        </div>
        {groupedCurrent.length===0 ? (
          <div className="bg-white rounded-xl p-10 text-center border border-gray-100">
            <Receipt className="w-8 h-8 text-gray-300 mx-auto mb-2"/>
            <p className="text-gray-400 text-sm">No current year collections for the selected filters</p>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedCurrent.map(([date, dateCols])=>{
              const dateTotal = dateCols.reduce((s,c)=>s+c.amount,0);
              const isExpanded = expandedDateCur===date || groupedCurrent.length===1;
              return (
                <div key={date} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                  <button onClick={()=>setExpandedDateCur(isExpanded?null:date)} className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${date===today?"bg-green-500":"bg-gray-300"}`}/>
                      <span className="font-semibold text-gray-800">{fmtDate(date)}</span>
                      {date===today && <span className="bg-green-100 text-green-700 text-xs px-2 py-0.5 rounded-full font-semibold">Today</span>}
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-500">{dateCols.length} collections</span>
                      <span className="font-black text-green-700">{fmt(dateTotal)}</span>
                      <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded?"rotate-180":""}`}/>
                    </div>
                  </button>
                  {isExpanded && (
                    <div className="border-t border-gray-100">
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[960px]">
                          <thead className="bg-gray-50">
                            <tr>{["Receipt No","Time","Student","Class","Amount","Mode","Collected By",""].map(h=><th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>)}</tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {[...dateCols].sort((a,b)=>a.time.localeCompare(b.time)).map(c=>(
                              <tr key={c.id} className="hover:bg-blue-50/30 transition-colors">
                                <td className="px-4 py-2.5 font-mono text-xs text-gray-500">{c.receiptNo}</td>
                                <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{formatTime12(c.time)}</td>
                                <td className="px-4 py-2.5"><p className="font-semibold text-gray-800">{c.studentName}</p><p className="text-xs text-gray-400">{c.rollNo}</p></td>
                                <td className="px-4 py-2.5 text-gray-600 whitespace-nowrap">Cls {c.class}-{c.section}</td>
                                <td className="px-4 py-2.5 font-black text-green-700 whitespace-nowrap">{fmt(c.amount)}</td>
                                <td className="px-4 py-2.5"><ModeTag mode={c.paymentMode}/></td>
                                <td className="px-4 py-2.5 text-gray-600 whitespace-nowrap text-xs">{c.collectedBy.split(" ")[0]}</td>
                                <td className="px-4 py-2.5"><button onClick={()=>setSelectedCol(c)} className="text-blue-500 hover:text-blue-700 p-1 rounded hover:bg-blue-50"><Eye className="w-4 h-4"/></button></td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot><tr className="bg-green-50"><td colSpan={5} className="px-4 py-2 font-bold text-gray-700">Day Total</td><td className="px-4 py-2 font-black text-green-700">{fmt(dateTotal)}</td><td colSpan={3}/></tr></tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Section 2: Previous Year Dues Collections ── */}
      <div>
        <div className="flex items-center gap-3 mb-3">
          <Clock className="w-4 h-4 text-amber-600"/>
          <h3 className="font-bold text-gray-800">Previous Year Collection</h3>
          <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-semibold">
            {prevYearFiltered.length} records · {fmt(prevYearFiltered.reduce((s,c)=>s+c.amount,0))}
          </span>
        </div>
        {groupedPrevYear.length===0 ? (
          <div className="bg-white rounded-xl p-10 text-center border border-gray-100">
            <AlertCircle className="w-8 h-8 text-gray-300 mx-auto mb-2"/>
            <p className="text-gray-400 text-sm">No previous year dues collected in this period</p>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedPrevYear.map(([date, dateCols])=>{
              const dateTotal = dateCols.reduce((s,c)=>s+c.amount,0);
              const isExpanded = expandedDatePrev===date || groupedPrevYear.length===1;
              return (
                <div key={date} className="bg-white rounded-xl shadow-sm border border-amber-100 overflow-hidden">
                  <button onClick={()=>setExpandedDatePrev(isExpanded?null:date)} className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-amber-50/30 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${date===today?"bg-amber-500":"bg-gray-300"}`}/>
                      <span className="font-semibold text-gray-800">{fmtDate(date)}</span>
                      {date===today && <span className="bg-amber-100 text-amber-700 text-xs px-2 py-0.5 rounded-full font-semibold">Today</span>}
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-500">{dateCols.length} collections</span>
                      <span className="font-black text-amber-700">{fmt(dateTotal)}</span>
                      <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded?"rotate-180":""}`}/>
                    </div>
                  </button>
                  {isExpanded && (
                    <div className="border-t border-amber-100">
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[960px]">
                          <thead className="bg-amber-50">
                            <tr>{["Receipt No","Time","Student","Class","Prev Due Paid","Mode","Collected By",""].map(h=><th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>)}</tr>
                          </thead>
                          <tbody className="divide-y divide-amber-50">
                            {[...dateCols].sort((a,b)=>a.time.localeCompare(b.time)).map(c=>(
                              <tr key={c.id} className="hover:bg-amber-50/50 transition-colors">
                                <td className="px-4 py-2.5 font-mono text-xs text-gray-500">{c.receiptNo}</td>
                                <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{formatTime12(c.time)}</td>
                                <td className="px-4 py-2.5"><p className="font-semibold text-gray-800">{c.studentName}</p><p className="text-xs text-gray-400">{c.rollNo}</p></td>
                                <td className="px-4 py-2.5 text-gray-600 whitespace-nowrap">Cls {c.class}-{c.section}</td>
                                <td className="px-4 py-2.5 font-black text-amber-700 whitespace-nowrap">{fmt(c.fbPreviousYearPending||c.amount)}</td>
                                <td className="px-4 py-2.5"><ModeTag mode={c.paymentMode}/></td>
                                <td className="px-4 py-2.5 text-gray-600 whitespace-nowrap text-xs">{c.collectedBy.split(" ")[0]}</td>
                                <td className="px-4 py-2.5"><button onClick={()=>setSelectedCol(c)} className="text-amber-500 hover:text-amber-700 p-1 rounded hover:bg-amber-50"><Eye className="w-4 h-4"/></button></td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot><tr className="bg-amber-50"><td colSpan={5} className="px-4 py-2 font-bold text-gray-700">Day Total</td><td className="px-4 py-2 font-black text-amber-700">{fmt(dateTotal)}</td><td colSpan={3}/></tr></tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {selectedCol && <CollectionDetailModal col={selectedCol} onClose={()=>setSelectedCol(null)}/>}
    </div>
  );
}

// ── Expenditure | Expense Reminder (the Expense Reminder subsection sits under the Expenditure menu) ──
function ExpenditureSection({ children }: { children: React.ReactNode }) {
  const [sub, setSub] = useState<"expenditure"|"reminder">("expenditure");
  return (
    <div className="space-y-4">
      <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 gap-1">
        {([["expenditure","Expenditure"],["reminder","Expense Reminder"]] as const).map(([k,l])=>(
          <button key={k} onClick={()=>setSub(k)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${sub===k?"bg-red-600 text-white shadow-sm":"text-gray-500 hover:bg-gray-50"}`}>{l}</button>
        ))}
      </div>
      {sub==="expenditure" ? children : <ExpenseReminders/>}
    </div>
  );
}

// ── ExpenditureTab ─────────────────────────────────────────────────────────────
function ExpenditureTab({ exps, teachers, staffs, hideSalarySection, fixedAccountant }: {
  exps: ExpenditureRecord[]; teachers: any[]; staffs: any[]; hideSalarySection?: boolean; fixedAccountant?: string;
}) {
  const { addExpenditure, updateExpenditure, expenditureCategories, expensePaymentModes, currentUser } = useSchoolData();
  const confirm = useConfirm();
  const isSuperAdmin = currentUser.role === "super_admin";
  const today = schoolDate();
  const ACCOUNTANTS = useMemo(() => [...new Set([currentUser.name, ...staffs.filter((s:any) => s.role === "Accountant").map((s:any) => s.name as string)])], [staffs, currentUser.name]);
  const [filterCat,  setFilterCat]  = useState("All");
  const [filterMode, setFilterMode] = useState("All");
  const [filterAcc,  setFilterAcc]  = useState(fixedAccountant||"All");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo,   setFilterTo]   = useState("");
  const [saved,      setSaved]      = useState(false);
  // The add form opens on demand with Back/Cancel, and closes back to the list after a save
  const [showAdd,    setShowAdd]    = useState(false);
  const [addError,   setAddError]   = useState<string|null>(null);
  const [editingRecord, setEditingRecord] = useState<ExpenditureRecord|null>(null);
  const [historyRecord, setHistoryRecord] = useState<ExpenditureRecord|null>(null);
  const [form, setForm] = useState({
    date:today, time:new Date().toTimeString().slice(0,5),
    description:"", category:"", amount:"",
    paidTo:"", paymentMode:"Cash", receiptNo:"", remarks:"",
    addedBy:fixedAccountant||currentUser.name,
  });

  const closeAdd = () => { setShowAdd(false); setAddError(null); };
  const handleAdd = async () => {
    if (!form.description.trim()) { setAddError("Enter a description."); return; }
    const amt = parseFloat(form.amount);
    if (isNaN(amt)||amt<=0) { setAddError("Enter an amount greater than ₹0."); return; }
    setAddError(null);
    if (!(await confirm(`Add expenditure of ₹${amt.toLocaleString("en-IN")} for "${form.description.trim()}"?`))) return;
    try {
      await addExpenditure({ date:form.date, time:form.time, description:form.description.trim(), category:form.category, amount:amt, paidTo:form.paidTo||undefined, paymentMode:form.paymentMode, addedBy:form.addedBy||fixedAccountant||currentUser.name, receiptNo:form.receiptNo||undefined, remarks:form.remarks||undefined });
    } catch (e: any) { setAddError(e?.message || "Could not add the expenditure. Please try again."); return; }
    setForm(f=>({...f,description:"",amount:"",paidTo:"",receiptNo:"",remarks:""}));
    setShowAdd(false);
    setSaved(true); setTimeout(()=>setSaved(false),2500);
  };

  const filtered = useMemo(()=>{
    let r = fixedAccountant ? exps.filter(e=>e.addedBy===fixedAccountant) : exps;
    return r.filter(e=>(filterCat==="All"||e.category===filterCat)&&(filterMode==="All"||e.paymentMode===filterMode)&&(filterAcc==="All"||e.addedBy===filterAcc)&&(!filterFrom||e.date>=filterFrom)&&(!filterTo||e.date<=filterTo));
  }, [exps, filterCat, filterMode, filterAcc, filterFrom, filterTo, fixedAccountant]);

  const catMap = useMemo(()=>{
    const map: Record<string,number>={};
    filtered.forEach(e=>{const c=e.category||"Uncategorized";map[c]=(map[c]||0)+e.amount;});
    return Object.entries(map).sort(([,a],[,b])=>b-a);
  }, [filtered]);

  const handleDownload = ()=>{
    downloadCSV("expenditure-report.csv",
      ["Date","Time","Description","Category","Amount","Paid To","Mode","Added By","Receipt No","Remarks"],
      filtered.map(e=>[e.date,formatTime12(e.time),e.description,e.category,e.amount,e.paidTo||"",e.paymentMode,e.addedBy,e.receiptNo||"",e.remarks||""])
    );
  };

  const PIE_COLORS_LOCAL = PIE_COLORS;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold text-gray-800 flex items-center gap-2"><Receipt className="w-4 h-4 text-red-500"/> Expenditure</h3>
        <div className="flex flex-wrap items-center gap-3">
          {saved && <span className="flex items-center gap-1.5 text-green-600 text-sm font-medium"><CheckCircle className="w-4 h-4"/> Expenditure added</span>}
          <button onClick={()=>{setAddError(null);setShowAdd(true);}} className="flex items-center gap-2 bg-red-600 text-white px-5 py-2.5 rounded-xl hover:bg-red-700 font-semibold text-sm shadow-sm"><Plus className="w-4 h-4"/> Add Expenditure</button>
        </div>
      </div>

      {showAdd && (
      <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={closeAdd}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e=>e.stopPropagation()}>
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-2xl z-10">
          <h2 className="text-lg font-black text-gray-800 flex items-center gap-2"><Plus className="w-5 h-5 text-red-500"/> Add New Expenditure</h2>
          <button onClick={closeAdd} aria-label="Close" className="p-2 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-500"/></button>
        </div>
        <div className="p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Date *</label><input type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-300"/></div>
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Time</label><TimeInput12 label="Time" value={form.time} onChange={v=>setForm(f=>({...f,time:v}))} /></div>
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Category *</label><select value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value,paidTo:""}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none bg-white">{expenditureCategories.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
          <div className="sm:col-span-2"><label className="block text-xs font-medium text-gray-500 mb-1">Description *</label><input placeholder="e.g. Chalk and stationery purchase" value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-300"/></div>
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Amount (₹) *</label><input type="text" inputMode="numeric" placeholder="0" value={form.amount} onChange={e=>setForm(f=>({...f,amount:filterAmount(e.target.value)}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-300"/></div>
          {form.category==="Staff & Salary" ? (
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Select Staff / Teacher</label>
              <select value={form.paidTo} onChange={e=>setForm(f=>({...f,paidTo:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none bg-white">
                <option value="">-- Select Person --</option>
                <optgroup label="Teachers">{teachers.map(t=><option key={t.id} value={`${t.name} (Teacher)`}>{t.name} - {t.subject||"General"}</option>)}</optgroup>
                <optgroup label="Staff">{staffs.map(s=><option key={s.id} value={`${s.name} (Staff - ${s.role})`}>{s.name} - {s.role}</option>)}</optgroup>
              </select>
            </div>
          ) : (
            <div><label className="block text-xs font-medium text-gray-500 mb-1">Paid To</label><input placeholder="Vendor / Person name" value={form.paidTo} onChange={e=>setForm(f=>({...f,paidTo:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-300"/></div>
          )}
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Payment Mode</label><select value={form.paymentMode} onChange={e=>setForm(f=>({...f,paymentMode:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none bg-white">{expensePaymentModes.map(m=><option key={m} value={m}>{m}</option>)}</select></div>
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Receipt No</label><input placeholder="Receipt number" value={form.receiptNo} onChange={e=>setForm(f=>({...f,receiptNo:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-300"/></div>
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Added By</label>
            {fixedAccountant ? <div className="w-full px-3 py-2 border border-gray-100 rounded-lg text-sm bg-gray-50 text-gray-700 font-semibold">{fixedAccountant}</div> : (
              <select value={form.addedBy} onChange={e=>setForm(f=>({...f,addedBy:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none bg-white">
                {ACCOUNTANTS.map(a=><option key={a} value={a}>{a}</option>)}
              </select>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-1"><label className="block text-xs font-medium text-gray-500 mb-1">Remarks</label><input placeholder="Optional notes" value={form.remarks} onChange={e=>setForm(f=>({...f,remarks:e.target.value}))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-300"/></div>
        </div>
        {addError && <p role="alert" className="mt-4 text-sm text-red-600 font-medium">⚠ {addError}</p>}
        <div className="flex flex-wrap items-center justify-end gap-3 mt-5">
          <button onClick={closeAdd} className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 font-semibold text-sm">Back</button>
          <button onClick={handleAdd} className="flex items-center gap-2 bg-red-600 text-white px-6 py-2.5 rounded-xl hover:bg-red-700 font-semibold text-sm shadow-sm"><Plus className="w-4 h-4"/> Add Expenditure</button>
        </div>
        </div>
      </div>
      </div>
      )}

      {catMap.length>0 && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 className="font-bold text-gray-800 mb-3">Category Breakdown</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={catMap.map(([n,v],i)=>({id:`cat-${i}`,name:n||"Uncategorized",value:v}))} cx="50%" cy="50%" outerRadius={75} dataKey="value" nameKey="name">
                  {catMap.map(([cat],index)=><Cell key={`cat-cell-${index}-${cat.replace(/[^a-zA-Z0-9]/g,"")}`} fill={PIE_COLORS_LOCAL[index%PIE_COLORS_LOCAL.length]}/>)}
                </Pie>
                <Tooltip formatter={(v:any)=>[fmt(Number(v)||0),"Amount"]}/><Legend/>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <h3 className="font-bold text-gray-800 mb-3">By Category</h3>
            <div className="space-y-2">
              {catMap.map(([cat,amt],i)=>{
                const tot=catMap.reduce((s,[,v])=>s+v,0);
                return (
                  <div key={cat}>
                    <div className="flex justify-between text-sm mb-0.5">
                      <span className="text-gray-600 flex items-center gap-2"><span className="w-2 h-2 rounded-full inline-block" style={{backgroundColor:PIE_COLORS_LOCAL[i%PIE_COLORS_LOCAL.length]}}/>{cat}</span>
                      <span className="font-semibold text-gray-800">{fmt(amt)}</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1"><div className="h-1 rounded-full" style={{width:`${tot>0?(amt/tot)*100:0}%`,backgroundColor:PIE_COLORS_LOCAL[i%PIE_COLORS_LOCAL.length]}}/></div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between"><span className="font-bold text-gray-800">Total</span><span className="font-black text-red-700">{fmt(catMap.reduce((s,[,v])=>s+v,0))}</span></div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
          <h3 className="font-bold text-gray-800">Expenditure Records</h3>
          <button onClick={handleDownload} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-semibold"><Download className="w-4 h-4"/> CSV</button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
          <select value={filterCat} onChange={e=>setFilterCat(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-300"><option value="All">All Categories</option>{expenditureCategories.map(c=><option key={c} value={c}>{c}</option>)}</select>
          <select value={filterMode} onChange={e=>setFilterMode(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-300">{["All",...expensePaymentModes].map(m=><option key={m} value={m}>{m==="All"?"All Modes":m}</option>)}</select>
          <select value={filterAcc} onChange={e=>setFilterAcc(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-300">{["All",...ACCOUNTANTS].map(a=><option key={a} value={a}>{a==="All"?"All Staff":a}</option>)}</select>
          <input type="date" value={filterFrom} onChange={e=>setFilterFrom(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-300"/>
          <input type="date" value={filterTo} onChange={e=>setFilterTo(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-300"/>
        </div>
        <p className="text-xs text-gray-400 mb-3">{filtered.length} records · Total: {fmt(filtered.reduce((s,e)=>s+e.amount,0))}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[1080px]">
            <thead className="bg-gray-50"><tr>{["#","Date","Time","Description","Category","Amount","Paid To","Mode","Added By","Receipt","Action"].map(h=><th key={h} className="px-3 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-50">
              {[...filtered].sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time)).map((e,i)=>(
                <tr key={e.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-3 py-2 text-gray-400 text-xs">{filtered.length-i}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-gray-600">{fmtDate(e.date)}</td>
                  <td className="px-3 py-2 text-gray-500">{formatTime12(e.time)}</td>
                  <td className="px-3 py-2 font-medium text-gray-800">{e.description}</td>
                  <td className="px-3 py-2"><span className="bg-indigo-100 text-indigo-700 text-xs px-2 py-0.5 rounded-full">{e.category}</span></td>
                  <td className="px-3 py-2 font-bold text-red-700 whitespace-nowrap">{fmt(e.amount)}</td>
                  <td className="px-3 py-2 text-gray-600 text-xs">{e.paidTo||"—"}</td>
                  <td className="px-3 py-2"><ModeTag mode={e.paymentMode}/></td>
                  <td className="px-3 py-2 text-xs text-gray-500">{e.addedBy.split(" ")[0]}</td>
                  <td className="px-3 py-2 font-mono text-xs text-gray-400">{e.receiptNo||"—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1">
                      {isSuperAdmin && (
                        <button onClick={()=>setEditingRecord(e)} title="Edit" className="text-blue-500 hover:text-blue-700 p-1 rounded hover:bg-blue-50"><Pencil className="w-3.5 h-3.5"/></button>
                      )}
                      {e.editHistory.length>0 && (
                        <button onClick={()=>setHistoryRecord(e)} title="Edit history" className="text-amber-500 hover:text-amber-700 p-1 rounded hover:bg-amber-50 flex items-center gap-0.5">
                          <History className="w-3.5 h-3.5"/><span className="text-[10px] font-semibold">{e.editHistory.length}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            {filtered.length>0 && <tfoot><tr className="bg-red-50 border-t-2 border-red-200"><td colSpan={5} className="px-3 py-2 font-bold text-gray-700">Total</td><td className="px-3 py-2 font-black text-red-700">{fmt(filtered.reduce((s,e)=>s+e.amount,0))}</td><td colSpan={5}/></tr></tfoot>}
          </table>
        </div>
      </div>

      {editingRecord && (
        <ExpenditureEditModal
          record={editingRecord}
          onSave={(id, data, changes) => updateExpenditure(id, data, changes)}
          onClose={() => setEditingRecord(null)}
        />
      )}
      {historyRecord && (
        <ExpenditureHistoryModal record={historyRecord} onClose={() => setHistoryRecord(null)} />
      )}
    </div>
  );
}

// ── Main FinanceManagement ─────────────────────────────────────────────────────
export function FinanceManagement({
  defaultTab = "overview", fixedAccountant,
  allowedTabs, hideSalarySection,
}: {
  defaultTab?: string; fixedAccountant?: string;
  allowedTabs?: string[]; hideSalarySection?: boolean;
}) {
  const { feeCollections, expenditureRecords, students, teachers, staffs, classList, feePaymentModes, institutionName, academicYear, currentUser } = useSchoolData();
  const isAccountant = currentUser.role === "accountant";
  // Accountants are always locked to their own name; super admin can still pass fixedAccountant explicitly.
  const effectiveFixedAccountant = isAccountant ? currentUser.name : fixedAccountant;
  // Only the Monthly Salary Bill panel hides for accountants — expenditure totals stay visible (scoped to their own entries).
  const hideSalaryPanel = hideSalarySection ?? isAccountant;
  const CLASSES_ALL = ["All", ...classList.map(c => c.id)];
  const MODES_ALL   = ["All", ...feePaymentModes];

  const resolvedDefault = allowedTabs && allowedTabs.length>0 && !allowedTabs.includes(defaultTab) ? allowedTabs[0] : defaultTab;
  const [activeTab,    setActiveTab]    = useState(resolvedDefault);
  const [period,       setPeriod]       = useState("month");
  const resultsRef = useRef<HTMLDivElement>(null); // the tabs + period box: a "View" card, a tab or a period scrolls here
  const [customFrom,   setCustomFrom]   = useState(academicYearStart());
  const [customTo,     setCustomTo]     = useState(schoolDate());
  const [filterAcc,    setFilterAcc]    = useState(effectiveFixedAccountant ?? "All");

  useEffect(() => { if (effectiveFixedAccountant) setFilterAcc(effectiveFixedAccountant); }, [effectiveFixedAccountant]);

  // real accountants only (Staffs with the role Accountant + the logged-in user); other names on old records sit under "Others"
  const REAL_ACCS = useMemo(()=>realAccountants(staffs, currentUser.name),[staffs,currentUser.name]);
  const ACCOUNTANT_OPTIONS = useMemo(()=>accountantOptions([...feeCollections.map(c=>c.collectedBy),...expenditureRecords.map(e=>e.addedBy)],REAL_ACCS),[feeCollections,expenditureRecords,REAL_ACCS]);

  const today = schoolDate();
  const { start:pStart, end:pEnd } = getPeriodRange(period, customFrom, customTo);
  const { start:mStart } = getPeriodRange("month");
  const { start:yStart } = getPeriodRange("year");

  const filteredCols = useMemo(()=>feeCollections.filter(c=>inRange(c.date,pStart,pEnd)&&matchesAccountant(c.collectedBy,filterAcc,REAL_ACCS)),[feeCollections,pStart,pEnd,filterAcc,REAL_ACCS]);
  const filteredExps = useMemo(()=>expenditureRecords.filter(e=>inRange(e.date,pStart,pEnd)&&matchesAccountant(e.addedBy,filterAcc,REAL_ACCS)),[expenditureRecords,pStart,pEnd,filterAcc,REAL_ACCS]);

  const now2 = new Date();
  const MONTHS2 = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const dynMonth = `${MONTHS2[now2.getMonth()]} ${now2.getFullYear()}`;
  const dynYear  = `${MONTHS2[ACADEMIC_YEAR.startMonth - 1]}–${MONTHS2[now2.getMonth()]} ${now2.getFullYear()}`;

  const flt = (arr: FeeCollection[], start: string, end: string) => arr.filter(c=>c.date>=start&&c.date<=end&&matchesAccountant(c.collectedBy,filterAcc,REAL_ACCS));
  const efl = (arr: ExpenditureRecord[], start: string, end: string) => arr.filter(e=>e.date>=start&&e.date<=end&&matchesAccountant(e.addedBy,filterAcc,REAL_ACCS));

  const todayAllCols   = useMemo(()=>flt(feeCollections,today,today),[feeCollections,today,filterAcc,REAL_ACCS]);
  const todayCol       = useMemo(()=>todayAllCols.reduce((s,c)=>s+c.amount,0),[todayAllCols]);
  const todayCurCol    = useMemo(()=>todayAllCols.reduce((s,c)=>s+c.amount-(c.fbPreviousYearPending||0),0),[todayAllCols]);
  const todayPrevDues  = useMemo(()=>todayAllCols.reduce((s,c)=>s+(c.fbPreviousYearPending||0),0),[todayAllCols]);

  const monthAllCols  = useMemo(()=>flt(feeCollections,mStart,today),[feeCollections,mStart,today,filterAcc,REAL_ACCS]);
  const monthCol      = useMemo(()=>monthAllCols.reduce((s,c)=>s+c.amount,0),[monthAllCols]);
  const monthCurCol   = useMemo(()=>monthAllCols.reduce((s,c)=>s+c.amount-(c.fbPreviousYearPending||0),0),[monthAllCols]);
  const monthPrevDues = useMemo(()=>monthAllCols.reduce((s,c)=>s+(c.fbPreviousYearPending||0),0),[monthAllCols]);

  const yearAllCols   = useMemo(()=>flt(feeCollections,yStart,today),[feeCollections,yStart,today,filterAcc,REAL_ACCS]);
  const yearCol       = useMemo(()=>yearAllCols.reduce((s,c)=>s+c.amount,0),[yearAllCols]);
  const yearCurCol    = useMemo(()=>yearAllCols.reduce((s,c)=>s+c.amount-(c.fbPreviousYearPending||0),0),[yearAllCols]);
  const prevYearCol   = useMemo(()=>yearAllCols.reduce((s,c)=>s+(c.fbPreviousYearPending||0),0),[yearAllCols]);

  const todayExp  = useMemo(()=>efl(expenditureRecords,today,today).reduce((s,e)=>s+e.amount,0),[expenditureRecords,today,filterAcc,REAL_ACCS]);
  const monthExp  = useMemo(()=>efl(expenditureRecords,mStart,today).reduce((s,e)=>s+e.amount,0),[expenditureRecords,mStart,today,filterAcc,REAL_ACCS]);
  const yearExp   = useMemo(()=>efl(expenditureRecords,yStart,today).reduce((s,e)=>s+e.amount,0),[expenditureRecords,yStart,today,filterAcc,REAL_ACCS]);

  const filteredStudents = students;

  const totalPending = useMemo(()=>filteredStudents.reduce((s,st)=>s+Math.max(0,computeNetFee(st)-(st.feesPaid||0)),0),[filteredStudents]);
  const oldPending   = useMemo(()=>filteredStudents.reduce((s,st)=>s+Math.max(0,st.fees.previousYearPending-st.fees.previousYearPendingDiscount),0),[filteredStudents]);

  const netBalance = yearCol - yearExp;
  const ALL_TABS = [{key:"overview",label:"Overview",icon:BarChart3},{key:"collections",label:"Fee Collections",icon:Receipt},{key:"expenditure",label:"Expenditure",icon:TrendingDown}];
  const TABS = allowedTabs ? ALL_TABS.filter(t=>allowedTabs.includes(t.key)) : ALL_TABS;
  const PERIOD_BTNS = [{key:"today",label:"Today"},{key:"week",label:"Week"},{key:"month",label:"Month"},{key:"year",label:"Year"},{key:"custom",label:"Custom"}];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] rounded-2xl p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div><h1 className="text-xl font-black flex items-center gap-2"><IndianRupee className="w-5 h-5 text-yellow-300"/> Financial Management</h1><p className="text-gray-300 text-sm mt-0.5">{institutionName||"School"} — AY {academicYear}</p></div>
        </div>
        <div className="flex flex-wrap gap-3">
          {!effectiveFixedAccountant && <select value={filterAcc} onChange={e=>setFilterAcc(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm bg-white/10 text-white border border-white/20 focus:outline-none">{ACCOUNTANT_OPTIONS.map(a=><option key={a.value} value={a.value} className="text-gray-900 bg-white">{a.label}</option>)}</select>}
          {effectiveFixedAccountant && <span className="px-3 py-1.5 rounded-lg text-sm bg-white/20 text-teal-200 border border-white/20 flex items-center gap-1">👤 {effectiveFixedAccountant}</span>}
        </div>
      </div>

      {/* Summary Row 1 — Collections */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Today's Collection" value={fmtL(todayCurCol)} prevValue={todayPrevDues>0?fmtL(todayPrevDues):undefined} curLabel="Current Year" prevLabel="Prev Year Dues" sub={`${todayAllCols.length} transaction${todayAllCols.length!==1?"s":""}`} icon={Banknote} color="bg-green-100 text-green-600" onClick={()=>{setActiveTab("collections");setPeriod("today");scrollToResult(resultsRef.current);}} clickLabel="View"/>
        <StatCard title="Month Collection" value={fmtL(monthCurCol)} prevValue={monthPrevDues>0?fmtL(monthPrevDues):undefined} curLabel="Current Year" prevLabel="Prev Year Dues" sub={`${dynMonth} · ${monthAllCols.length} transactions`} icon={TrendingUp} color="bg-blue-100 text-blue-600" onClick={()=>{setActiveTab("collections");setPeriod("month");scrollToResult(resultsRef.current);}} clickLabel="View"/>
        <StatCard title="Year Collection" value={fmtL(yearCurCol)} prevValue={prevYearCol>0?fmtL(prevYearCol):undefined} curLabel="Current Year" prevLabel="Prev Year Dues" sub={`${dynYear} · ${yearAllCols.length} transactions`} icon={BarChart3} color="bg-indigo-100 text-indigo-600" onClick={()=>{setActiveTab("collections");setPeriod("year");scrollToResult(resultsRef.current);}} clickLabel="View"/>
        <StatCard title="Total Dues Recovered" value={fmtL(prevYearCol)} sub={`This AY · ${yearAllCols.filter(c=>(c.fbPreviousYearPending||0)>0).length} receipts`} icon={AlertCircle} color="bg-amber-100 text-amber-600" onClick={()=>{setActiveTab("collections");setPeriod("year");scrollToResult(resultsRef.current);}} clickLabel="View"/>
      </div>

      {/* Summary Row 2 — Pending + Expenditure */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Pending Fees" value={fmtL(totalPending)} sub={`Old dues pending: ${fmtL(oldPending)}`} icon={AlertCircle} color="bg-orange-100 text-orange-600"/>
        <StatCard title="Today's Expenditure" value={fmtL(todayExp)} sub={`${expenditureRecords.filter(e=>e.date===today && (!isAccountant||e.addedBy===currentUser.name)).length} entries`} icon={TrendingDown} color="bg-red-100 text-red-600" onClick={()=>{setActiveTab("expenditure");setPeriod("today");scrollToResult(resultsRef.current);}} clickLabel="View"/>
        <StatCard title="Month Expenditure" value={fmtL(monthExp)} sub={dynMonth} icon={CreditCard} color="bg-rose-100 text-rose-600" onClick={()=>{setActiveTab("expenditure");setPeriod("month");scrollToResult(resultsRef.current);}} clickLabel="View"/>
        <StatCard title={netBalance>=0?"Net Surplus (Year)":"Net Deficit (Year)"} value={fmtL(Math.abs(netBalance))} sub="Collection − Expenditure" icon={netBalance>=0?ArrowUpRight:ArrowDownRight} color={netBalance>=0?"bg-teal-100 text-teal-600":"bg-amber-100 text-amber-600"}/>
      </div>

      {/* Tab Nav + Period filter — the period filter only affects the tab content below, so it lives here rather than the page header */}
      <div ref={resultsRef} className="bg-white rounded-xl shadow-sm border border-gray-100 scroll-mt-4">
        <div className="flex overflow-x-auto">
          {TABS.map(tab=>{const Icon=tab.icon;return(
            <button key={tab.key} onClick={()=>{setActiveTab(tab.key);scrollToResult(resultsRef.current);}} className={`flex items-center gap-2 px-5 py-3.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-all ${activeTab===tab.key?"border-blue-600 text-blue-700 bg-blue-50":"border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50"}`}>
              <Icon className="w-4 h-4"/> {tab.label}
            </button>
          );})}
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-t border-gray-100 bg-gray-50/60">
          <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mr-1">Period</span>
          {PERIOD_BTNS.map(b=><button key={b.key} onClick={()=>{setPeriod(b.key);scrollToResult(resultsRef.current);}} className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${period===b.key?"bg-blue-600 text-white":"bg-white text-gray-600 border border-gray-200 hover:bg-gray-100"}`}>{b.label}</button>)}
        </div>
        {period==="custom" && (
          <div className="flex items-center gap-3 px-4 pb-3 flex-wrap border-t border-gray-100 pt-3">
            <input type="date" value={customFrom} onChange={e=>setCustomFrom(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-300"/>
            <span className="text-gray-400 text-sm">to</span>
            <input type="date" value={customTo} onChange={e=>setCustomTo(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-300"/>
          </div>
        )}
      </div>

      {/* Tab Content */}
      <div>
        {activeTab==="overview"    && <OverviewTab     cols={filteredCols} exps={filteredExps} students={filteredStudents} teachers={teachers} staffs={staffs} hideSalarySection={hideSalaryPanel}/>}
        {activeTab==="collections" && <CollectionsTab  cols={filteredCols} allCols={feeCollections} period={period} accountant={filterAcc} fixedAccountant={effectiveFixedAccountant} classList={classList} feePaymentModes={feePaymentModes}/>}
        {activeTab==="expenditure" && <ExpenditureSection><ExpenditureTab  exps={filteredExps} teachers={teachers} staffs={staffs} hideSalarySection={hideSalaryPanel} fixedAccountant={effectiveFixedAccountant}/></ExpenditureSection>}
      </div>
    </div>
  );
}
