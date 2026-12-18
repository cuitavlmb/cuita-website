"use client";
import { Fragment, useState, useMemo, useEffect, useRef } from "react";
import { schoolDate } from "@/config/school.config";
import { scrollToResult } from "@/lib/scrollToResult";
import { realAccountants, accountantOptions, matchesAccountant, accountantGroup } from "@/lib/accountantNames";
import {
  FileBarChart, Download, Filter, BookOpen, User2,
  Calendar, BarChart3, TrendingDown, AlertCircle,
  IndianRupee, ChevronDown,
} from "lucide-react";
import { useSchoolData, calcStudentTotalFee, FeeCollection } from "@/context/SuperAdminDataContext";
import { fmt, fmtL, downloadCSV } from "./FinanceManagement";

const fmtDate = (d: string) => {
  if (!d) return "";
  const [y, m, day] = d.split("-");
  const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${day} ${M[+m-1]} ${y}`;
};

const REPORT_TYPES = [
  { value:"accountant-report", label:"Accountant-wise",      icon:User2,       desc:"Collections by accountant" },
  { value:"class-section",     label:"Class/Section Report", icon:BookOpen,    desc:"Fee status per class & section" },
  { value:"daily-report",      label:"Daily Collection",     icon:Calendar,    desc:"Day-by-day collection" },
  { value:"monthly-report",    label:"Monthly Summary",      icon:BarChart3,   desc:"Month-wise income vs expense" },
  { value:"pending-fee",       label:"Pending Fees",         icon:AlertCircle, desc:"Students with dues" },
  { value:"expenditure-report",label:"Expenditure Report",   icon:TrendingDown,desc:"All expenditure records" },
  { value:"salary-report",     label:"Salary Report",        icon:IndianRupee, desc:"Teacher & Staff salaries" },
  { value:"financial-summary", label:"Financial Summary",    icon:FileBarChart,desc:"Overall P&L view" },
];

export function ReportsManagement({ fixedAccountant, hideSalary }: { fixedAccountant?: string; hideSalary?: boolean } = {}) {
  const { feeCollections, expenditureRecords, students, teachers, staffs, classList, institutionName, academicYear, currentUser } = useSchoolData();
  const isAccountant = currentUser.role === "accountant";
  // Accountants are always locked to their own name and never see the salary report.
  const effectiveFixedAccountant = isAccountant ? currentUser.name : fixedAccountant;
  const effectiveHideSalary = hideSalary ?? isAccountant;
  const CLASSES_ALL = ["All", ...classList.map(c => c.id)];

  // real accountants only (Staffs with the role Accountant + the logged-in user); other names on old records sit under "Others"
  const REAL_ACCS = useMemo(()=>realAccountants(staffs, currentUser.name),[staffs,currentUser.name]);
  const ACCOUNTANT_OPTIONS = useMemo(()=>accountantOptions([...feeCollections.map(c=>c.collectedBy),...expenditureRecords.map(e=>e.addedBy)],REAL_ACCS),[feeCollections,expenditureRecords,REAL_ACCS]);

  const availableReportTypes = useMemo(()=>
    effectiveHideSalary ? REPORT_TYPES.filter(r=>r.value!=="salary-report") : REPORT_TYPES,
    [effectiveHideSalary]
  );

  const [reportType,    setReportType]    = useState("accountant-report");
  const filtersRef = useRef<HTMLDivElement>(null); // choosing a report type scrolls to its filters and result
  const [filterClass,   setFilterClass]   = useState("All");
  const [filterSection, setFilterSection] = useState("All");
  const [filterAccount, setFilterAccount] = useState(effectiveFixedAccountant ?? "All");
  const [filterFrom,    setFilterFrom]    = useState(()=>{ const t=new Date(); return schoolDate(new Date(t.getMonth()>=3?t.getFullYear():t.getFullYear()-1,3,1)); });
  const [filterTo,      setFilterTo]      = useState(schoolDate());

  const [expandedRow, setExpandedRow] = useState<number|null>(null);

  useEffect(()=>{ if (effectiveFixedAccountant) setFilterAccount(effectiveFixedAccountant); },[effectiveFixedAccountant]);
  useEffect(()=>{ setExpandedRow(null); },[reportType,filterClass,filterSection,filterAccount,filterFrom,filterTo]);

  // Monthly Summary and Daily Collection are single-period reports, not ranges —
  // snap the underlying from/to bounds to a whole month or a single day whenever
  // the report type switches into one of these.
  useEffect(()=>{
    if (reportType==="monthly-report") {
      const [y,m]=filterFrom.split("-");
      const first=`${y}-${m}-01`;
      const last=schoolDate(new Date(+y,+m,0));
      if (filterFrom!==first||filterTo!==last) { setFilterFrom(first); setFilterTo(last); }
    } else if (reportType==="daily-report") {
      if (filterFrom!==filterTo) setFilterFrom(filterTo);
    }
  },[reportType]);

  const filteredCols = useMemo(()=>feeCollections.filter(c=>
    (filterClass==="All"||c.class===filterClass)&&(filterSection==="All"||c.section===filterSection)&&
    matchesAccountant(c.collectedBy,filterAccount,REAL_ACCS)&&
    c.date>=filterFrom&&c.date<=filterTo
  ),[feeCollections,filterClass,filterSection,filterAccount,filterFrom,filterTo,REAL_ACCS]);

  // Same filters as filteredCols but WITHOUT the date bound — "Paid"/"Pending" totals are
  // lifetime figures, so the expand-detail view needs every matching receipt (not just the
  // ones inside the selected date range) to reconcile with those totals.
  const unboundedCols = useMemo(()=>feeCollections.filter(c=>
    (filterClass==="All"||c.class===filterClass)&&(filterSection==="All"||c.section===filterSection)&&
    matchesAccountant(c.collectedBy,filterAccount,REAL_ACCS)
  ),[feeCollections,filterClass,filterSection,filterAccount,REAL_ACCS]);

  const filteredExps = useMemo(()=>expenditureRecords.filter(e=>
    e.date>=filterFrom&&e.date<=filterTo&&matchesAccountant(e.addedBy,filterAccount,REAL_ACCS)
  ),[expenditureRecords,filterFrom,filterTo,filterAccount,REAL_ACCS]);

  const filteredStudents = useMemo(()=>students.filter(s=>
    (filterClass==="All"||s.class===filterClass)&&(filterSection==="All"||s.section===filterSection)
  ),[students,filterClass,filterSection]);

  const reportData = useMemo(()=>{
    if (reportType==="accountant-report") {
      const accs=[...new Set(filteredCols.map(c=>accountantGroup(c.collectedBy,REAL_ACCS)))].sort();
      const rowRecords:FeeCollection[][]=[];
      const rows=accs.map(acc=>{
        const accCols=filteredCols.filter(c=>accountantGroup(c.collectedBy,REAL_ACCS)===acc);
        rowRecords.push(accCols);
        const total=accCols.reduce((s,c)=>s+c.amount,0);
        const cash=accCols.filter(c=>c.paymentMode==="Cash").reduce((s,c)=>s+c.amount,0);
        const online=accCols.filter(c=>c.paymentMode==="Online").reduce((s,c)=>s+c.amount,0);
        const dd=accCols.filter(c=>c.paymentMode==="DD").reduce((s,c)=>s+c.amount,0);
        const cheque=accCols.filter(c=>c.paymentMode==="Cheque").reduce((s,c)=>s+c.amount,0);
        return {accountant:acc,transactions:accCols.length,total,cash,online,dd,cheque};
      });
      return {headers:["Accountant","Transactions","Total","Cash","Online","DD","Cheque"],rows,rowRecords};
    }
    if (reportType==="class-section") {
      const keys=[...new Set(filteredCols.map(c=>`${c.class}|${c.section}`))].sort();
      const rowRecords:FeeCollection[][]=[];
      const rows=keys.map(key=>{
        const [cls,sec]=key.split("|");
        const clsCols=filteredCols.filter(c=>c.class===cls&&c.section===sec);
        rowRecords.push(unboundedCols.filter(c=>c.class===cls&&c.section===sec));
        const sts=filteredStudents.filter(s=>s.class===cls&&s.section===sec);
        const totalFee=sts.reduce((sum,s)=>sum+calcStudentTotalFee(s),0);
        const paid=sts.reduce((sum,s)=>sum+(s.feesPaid||0),0);
        const pending=Math.max(0,totalFee-paid);
        const collected=clsCols.reduce((s,c)=>s+c.amount,0);
        return {class:`Class ${cls}`,section:sec,students:sts.length,transactions:clsCols.length,totalFee,paid,pending,periodCollected:collected};
      });
      return {headers:["Class","Section","Students","Transactions","Total Fee","Paid","Pending","Period Collected"],rows,rowRecords};
    }
    if (reportType==="daily-report") {
      const days: Record<string,{date:string;cols:FeeCollection[];amount:number;cash:number;online:number;dd:number;cheque:number}>={};
      filteredCols.forEach(c=>{
        if (!days[c.date]) days[c.date]={date:c.date,cols:[],amount:0,cash:0,online:0,dd:0,cheque:0};
        days[c.date].cols.push(c);days[c.date].amount+=c.amount;
        if(c.paymentMode==="Cash")   days[c.date].cash+=c.amount;
        if(c.paymentMode==="Online") days[c.date].online+=c.amount;
        if(c.paymentMode==="DD")     days[c.date].dd+=c.amount;
        if(c.paymentMode==="Cheque") days[c.date].cheque+=c.amount;
      });
      const sortedDays=Object.values(days).sort((a,b)=>b.date.localeCompare(a.date));
      const rowRecords=sortedDays.map(d=>d.cols);
      const rows=sortedDays.map(d=>({
        date:fmtDate(d.date),transactions:d.cols.length,total:d.amount,cash:d.cash,online:d.online,dd:d.dd,cheque:d.cheque,
      }));
      return {headers:["Date","Transactions","Total","Cash","Online","DD","Cheque"],rows,rowRecords};
    }
    if (reportType==="monthly-report") {
      const months: Record<string,{month:string;colAmt:number;expAmt:number;colCount:number}>={};
      filteredCols.forEach(c=>{const m=c.date.slice(0,7);if(!months[m])months[m]={month:m,colAmt:0,expAmt:0,colCount:0};months[m].colAmt+=c.amount;months[m].colCount++;});
      filteredExps.forEach(e=>{const m=e.date.slice(0,7);if(!months[m])months[m]={month:m,colAmt:0,expAmt:0,colCount:0};months[m].expAmt+=e.amount;});
      const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      const rows=Object.values(months).sort((a,b)=>b.month.localeCompare(a.month)).map(d=>{
        const [y,mo]=d.month.split("-");
        return {month:`${MONTHS[+mo-1]} ${y}`,collections:d.colAmt,transactions:d.colCount,expenditure:d.expAmt,net:d.colAmt-d.expAmt};
      });
      return {headers:["Month","Collections","Transactions","Expenditure","Net Balance"],rows};
    }
    if (reportType==="pending-fee") {
      const rows=filteredStudents
        .map(s=>{const total=calcStudentTotalFee(s);const pending=Math.max(0,total-(s.feesPaid||0));const oldDue=Math.max(0,s.fees.previousYearPending-s.fees.previousYearPendingDiscount);return {name:s.name,rollNo:s.rollNo,class:`Class ${s.class}-${s.section}`,totalFee:total,paid:s.feesPaid||0,pending,oldDue};})
        .filter(r=>r.pending>0).sort((a,b)=>b.pending-a.pending);
      return {headers:["Name","Roll No","Class","Total Fee","Paid","Pending","Old Dues"],rows};
    }
    if (reportType==="expenditure-report") {
      const rows=[...filteredExps].sort((a,b)=>b.date.localeCompare(a.date)).map(e=>({date:fmtDate(e.date),description:e.description,category:e.category,amount:e.amount,paidTo:e.paidTo||"—",mode:e.paymentMode,addedBy:e.addedBy,receiptNo:e.receiptNo||"—"}));
      return {headers:["Date","Description","Category","Amount","Paid To","Mode","Added By","Receipt No"],rows};
    }
    if (reportType==="salary-report") {
      const teacherRows=teachers.map(t=>({name:t.name,type:"Teacher",subject:t.subject||"—",qualification:t.qualification||"—",experience:`${t.experience} yrs`,monthlySalary:t.salary,annualSalary:t.salary*12}));
      const staffRows=staffs.map(s=>({name:s.name,type:"Staff",subject:s.role||"—",qualification:"—",experience:"—",monthlySalary:s.salary,annualSalary:s.salary*12}));
      return {headers:["Name","Type","Subject/Role","Qualification","Experience","Monthly Salary","Annual Salary"],rows:[...teacherRows,...staffRows].sort((a,b)=>b.monthlySalary-a.monthlySalary)};
    }
    if (reportType==="financial-summary") {
      const totalCol=filteredCols.reduce((s,c)=>s+c.amount,0);
      const totalExp=filteredExps.reduce((s,e)=>s+e.amount,0);
      const teacherSalary=teachers.reduce((s,t)=>s+(t.salary||0),0);
      const staffSalary=staffs.reduce((s,st)=>s+(st.salary||0),0);
      const totalMonthlySalary=teacherSalary+staffSalary;
      const totalFeeBase=filteredStudents.reduce((s,st)=>s+calcStudentTotalFee(st),0);
      const totalPaid=filteredStudents.reduce((s,st)=>s+(st.feesPaid||0),0);
      const totalPending=Math.max(0,totalFeeBase-totalPaid);
      const oldDues=filteredStudents.reduce((s,st)=>s+Math.max(0,st.fees.previousYearPending-st.fees.previousYearPendingDiscount),0);
      const cashAmt=filteredCols.filter(c=>c.paymentMode==="Cash").reduce((s,c)=>s+c.amount,0);
      const onlineAmt=filteredCols.filter(c=>c.paymentMode==="Online").reduce((s,c)=>s+c.amount,0);
      const ddAmt=filteredCols.filter(c=>c.paymentMode==="DD").reduce((s,c)=>s+c.amount,0);
      const chequeAmt=filteredCols.filter(c=>c.paymentMode==="Cheque").reduce((s,c)=>s+c.amount,0);
      const rows=[
        {item:"── INCOME ──",amount:0},{item:"Total Fee Collected (Period)",amount:totalCol},
        {item:"  · Cash",amount:cashAmt},{item:"  · Online",amount:onlineAmt},{item:"  · DD",amount:ddAmt},{item:"  · Cheque",amount:chequeAmt},
        {item:"── EXPENDITURE ──",amount:0},{item:"Total Expenditure (Period)",amount:totalExp},
        {item:"Monthly Salary Bill (Teachers)",amount:teacherSalary},{item:"Monthly Salary Bill (Staff)",amount:staffSalary},
        {item:"Total Monthly Salary Obligation",amount:totalMonthlySalary},{item:"Annual Salary Commitment",amount:totalMonthlySalary*12},
        {item:"── BALANCE ──",amount:0},{item:"Net Balance (Collection − Expenditure)",amount:totalCol-totalExp},
        {item:"── FEE STATUS (ALL STUDENTS) ──",amount:0},{item:"Total Fee (This Year)",amount:totalFeeBase},
        {item:"Total Fees Paid",amount:totalPaid},{item:"Total Pending Fees",amount:totalPending},{item:"Old/Previous Year Dues",amount:oldDues},
      ];
      return {headers:["Description","Amount (₹)"],rows};
    }
    return {headers:[],rows:[]};
  },[reportType,filteredCols,unboundedCols,filteredExps,filteredStudents,students,teachers,staffs,filterFrom,filterTo]);

  const isCurrencyHeader=(h:string)=>/amount|fee|paid|pending|collection|expenditure|balance|total|cash|online|dd|cheque|dues|salary/i.test(h);
  const isNumericHeader=(h:string)=>/amount|fee|paid|pending|collection|expenditure|balance|total|cash|online|dd|cheque|dues|salary|receipts|transactions/i.test(h);

  const handleDownload=()=>{
    if (!reportData.rows.length) return;
    const rows=reportData.rows.map(row=>Object.values(row as Record<string,any>));
    downloadCSV(`${reportType}-${filterFrom}-to-${filterTo}.csv`, reportData.headers, rows);
  };

  const sectionOpts=filterClass==="All"?["All"]:["All", ...(classList.find(c=>c.id===filterClass)?.sections ?? [])];
  const currentReport=availableReportTypes.find(r=>r.value===reportType)!;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] rounded-2xl p-5 text-white">
        <h1 className="text-xl font-black flex items-center gap-2"><FileBarChart className="w-5 h-5 text-yellow-300"/> Reports &amp; Analytics</h1>
        <p className="text-gray-300 text-sm mt-0.5">{institutionName||"School"} — Comprehensive Financial Reports</p>
      </div>

      {/* Report Type Selector */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><FileBarChart className="w-4 h-4 text-indigo-500"/> Select Report Type</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {availableReportTypes.map(rt=>{
            const Icon=rt.icon;const active=reportType===rt.value;
            return (
              <button key={rt.value} onClick={()=>{setReportType(rt.value);scrollToResult(filtersRef.current);}}
                className={`flex flex-col items-start gap-1 p-3 rounded-xl border-2 transition-all text-left ${active?"border-indigo-500 bg-indigo-50":"border-gray-100 hover:border-indigo-200 hover:bg-gray-50"}`}>
                <div className={`flex items-center gap-1.5 ${active?"text-indigo-700":"text-gray-600"}`}><Icon className="w-4 h-4"/><span className="text-xs font-bold">{rt.label}</span></div>
                <span className="text-xs text-gray-400 leading-tight">{rt.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters */}
      <div ref={filtersRef} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 scroll-mt-4">
        <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2"><Filter className="w-4 h-4"/> Report Filters</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {reportType==="pending-fee" ? null : reportType==="monthly-report" ? (
            <div><label className="text-xs text-gray-500 mb-1 block">Month</label><input type="month" value={filterFrom.slice(0,7)} onChange={e=>{const v=e.target.value;if(!v)return;const [y,m]=v.split("-");setFilterFrom(`${y}-${m}-01`);setFilterTo(schoolDate(new Date(+y,+m,0)));}} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"/></div>
          ) : reportType==="daily-report" ? (
            <div><label className="text-xs text-gray-500 mb-1 block">Date</label><input type="date" value={filterTo} onChange={e=>{setFilterFrom(e.target.value);setFilterTo(e.target.value);}} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"/></div>
          ) : (
            <>
              <div><label className="text-xs text-gray-500 mb-1 block">From Date</label><input type="date" value={filterFrom} onChange={e=>setFilterFrom(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"/></div>
              <div><label className="text-xs text-gray-500 mb-1 block">To Date</label><input type="date" value={filterTo} onChange={e=>setFilterTo(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"/></div>
            </>
          )}
          {reportType!=="pending-fee" && (
            <div><label className="text-xs text-gray-500 mb-1 block">Accountant</label>
              {effectiveFixedAccountant ? <div className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 font-semibold text-gray-700">{effectiveFixedAccountant}</div> : (
                <select value={filterAccount} onChange={e=>setFilterAccount(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300">{ACCOUNTANT_OPTIONS.map(a=><option key={a.value} value={a.value}>{a.label}</option>)}</select>
              )}
            </div>
          )}
          <div><label className="text-xs text-gray-500 mb-1 block">Class</label><select value={filterClass} onChange={e=>{setFilterClass(e.target.value);setFilterSection("All");}} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300">{CLASSES_ALL.map(c=><option key={c} value={c}>{c==="All"?"All Classes":`Class ${c}`}</option>)}</select></div>
          <div><label className="text-xs text-gray-500 mb-1 block">Section</label><select value={filterSection} onChange={e=>setFilterSection(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300">{sectionOpts.map(s=><option key={s} value={s}>{s==="All"?"All Sections":s}</option>)}</select></div>
        </div>
        <div className="flex gap-3 mt-4 items-center flex-wrap">
          {reportType!=="monthly-report" && reportType!=="daily-report" && reportType!=="pending-fee" && (
            <div className="flex gap-2 flex-wrap">
              {[
                {label:"Today",      action:()=>{const t=schoolDate();setFilterFrom(t);setFilterTo(t);}},
                {label:"This Month", action:()=>{const t=new Date();setFilterFrom(schoolDate(new Date(t.getFullYear(),t.getMonth(),1)));setFilterTo(schoolDate(t));}},
                {label:"This Year",  action:()=>{const t=new Date();setFilterFrom(`${t.getFullYear()}-01-01`);setFilterTo(schoolDate(t));}},
                {label:"Full AY",    action:()=>{const t=new Date();setFilterFrom(schoolDate(new Date(t.getMonth()>=3?t.getFullYear():t.getFullYear()-1,3,1)));setFilterTo(schoolDate(t));}},
              ].map(b=><button key={b.label} onClick={b.action} className="px-3 py-1.5 text-xs font-semibold bg-indigo-100 text-indigo-700 rounded-lg hover:bg-indigo-200 transition-colors">{b.label}</button>)}
            </div>
          )}
          <button onClick={handleDownload} disabled={!reportData.rows.length} className="flex items-center gap-2 bg-green-600 text-white px-5 py-2 rounded-lg hover:bg-green-700 text-sm font-semibold disabled:opacity-50 ml-auto"><Download className="w-4 h-4"/> Download CSV</button>
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h3 className="font-bold text-gray-800 flex items-center gap-2">
              {currentReport && <currentReport.icon className="w-4 h-4 text-indigo-600"/>}
              {currentReport?.label}
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {reportType!=="pending-fee"&&`${fmtDate(filterFrom)} — ${fmtDate(filterTo)} · `}
              {reportType!=="pending-fee"&&filterAccount!=="All"&&`${ACCOUNTANT_OPTIONS.find(o=>o.value===filterAccount)?.label??filterAccount} · `}
              {reportData.rows.length} records
            </p>
          </div>
        </div>
        {reportData.rows.length===0 ? (
          <div className="text-center py-16"><FileBarChart className="w-10 h-10 text-gray-300 mx-auto mb-3"/><p className="text-gray-400 text-sm">No data for the selected filters</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[800px]">
              <thead className="bg-indigo-50">
                <tr>{reportData.headers.map(h=><th key={h} className="px-4 py-3 text-left text-xs font-semibold text-indigo-700 uppercase whitespace-nowrap">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {reportData.rows.map((row,i)=>{
                  const vals=Object.values(row as Record<string,any>);
                  const isHeader=typeof vals[0]==="string"&&vals[0].startsWith("──");
                  const records=(reportData as any).rowRecords?.[i] as FeeCollection[] | undefined;
                  const expandable=!!records && records.length>0;
                  const isExpanded=expandedRow===i;
                  return (
                    <Fragment key={i}>
                      <tr
                        className={`transition-colors ${isHeader?"bg-gray-100":"hover:bg-gray-50"} ${expandable?"cursor-pointer":""}`}
                        onClick={()=>{ if (expandable) setExpandedRow(isExpanded?null:i); }}
                      >
                        {vals.map((v,j)=>{
                          const hdr=reportData.headers[j]||"";
                          const isPending=hdr.toLowerCase().includes("pending")&&typeof v==="number"&&v>0;
                          const isNeg=(hdr.toLowerCase().includes("net")||hdr.toLowerCase().includes("balance"))&&typeof v==="number"&&v<0;
                          const isZeroHeader=isHeader&&j===1&&v===0;
                          const displayVal=()=>{
                            if(isZeroHeader) return "";
                            if(typeof v==="number") return isCurrencyHeader(hdr)?fmt(v):v.toLocaleString("en-IN");
                            return v;
                          };
                          return (
                            <td key={j} className={`px-4 py-2.5 whitespace-nowrap ${isHeader?"font-bold text-gray-600 text-xs uppercase":""}${isNumericHeader(hdr)&&!isHeader?" font-semibold text-gray-800":" text-gray-700"}${isPending?" text-orange-600 font-bold":""}${isNeg?" text-red-600 font-bold":""}`}>
                              <span className="inline-flex items-center gap-1.5">
                                {j===0 && expandable && <ChevronDown className={`w-3.5 h-3.5 text-indigo-400 transition-transform ${isExpanded?"rotate-180":""}`}/>}
                                {displayVal()}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                      {expandable && isExpanded && (()=>{
                        const sorted=[...records!].sort((a,b)=>b.date.localeCompare(a.date));
                        const outsideCount=sorted.filter(rec=>rec.date<filterFrom||rec.date>filterTo).length;
                        return (
                        <tr>
                          <td colSpan={reportData.headers.length} className="bg-indigo-50/50 px-4 py-3">
                            {outsideCount>0 && (
                              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 mb-2">
                                {outsideCount} of {sorted.length} transaction{sorted.length===1?"":"s"} {outsideCount===1?"is":"are"} dated outside your selected range ({fmtDate(filterFrom)} – {fmtDate(filterTo)}) — shown below so totals reconcile with the lifetime figures.
                              </p>
                            )}
                            <div className="overflow-x-auto rounded-lg border border-indigo-100 bg-white">
                              <table className="w-full text-xs min-w-[720px]">
                                <thead className="bg-indigo-100/70">
                                  <tr>
                                    {["Receipt No","Date","Student","Class","Amount","Mode",""].map(h=>
                                      <th key={h} className="px-3 py-2 text-left font-semibold text-indigo-700 uppercase whitespace-nowrap">{h}</th>
                                    )}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                  {sorted.map(rec=>{
                                    const outsidePeriod=rec.date<filterFrom||rec.date>filterTo;
                                    return (
                                    <tr key={rec.id} className={`hover:bg-gray-50 ${outsidePeriod?"opacity-60":""}`}>
                                      <td className="px-3 py-2 whitespace-nowrap text-gray-600">{rec.receiptNo||"—"}</td>
                                      <td className="px-3 py-2 whitespace-nowrap text-gray-600">{fmtDate(rec.date)}</td>
                                      <td className="px-3 py-2 whitespace-nowrap text-gray-800 font-medium">{rec.studentName}</td>
                                      <td className="px-3 py-2 whitespace-nowrap text-gray-600">{rec.class}-{rec.section}</td>
                                      <td className="px-3 py-2 whitespace-nowrap font-semibold text-gray-800">{fmt(rec.amount)}</td>
                                      <td className="px-3 py-2 whitespace-nowrap text-gray-600">{rec.paymentMode}</td>
                                      <td className="px-3 py-2 whitespace-nowrap">{outsidePeriod && <span className="text-[10px] font-semibold text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">OUTSIDE PERIOD</span>}</td>
                                    </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                        );
                      })()}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-indigo-100 border-t-2 border-indigo-300">
                  {reportData.headers.map((h,j)=>{
                    const vals=reportData.rows.map(r=>{const v=Object.values(r as Record<string,any>)[j];return typeof v==="number"?v:null;}).filter(v=>v!==null) as number[];
                    const allNum=vals.length===reportData.rows.length;
                    const sum=vals.reduce((s,v)=>s+v,0);
                    return <td key={h} className="px-4 py-2.5 font-black text-indigo-800 whitespace-nowrap">{j===0?"TOTAL":allNum?(isCurrencyHeader(h)?fmt(sum):sum.toLocaleString("en-IN")):""}</td>;
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
