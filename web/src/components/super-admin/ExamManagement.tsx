"use client";
import { cleanMark, isAbsentMark, ABSENT } from "@/lib/markInput";
import { subjectGradeForMarks } from "@/config/school.config";
import { formatTime12 } from "@/lib/time12";
import { overallGradeOf } from "@/config/school.config";
import { TimeInput12 } from "@/components/shared/TimeInput12";
import { useState, useMemo, useEffect, useRef } from "react";
import {
  CalendarDays, Plus, Trash2, X, Check, BookOpen,
  Trophy, Save, AlertCircle, CheckCircle2, Clock, Ticket, Pencil, Download,
  Settings2, Lock, FileText, Send,
} from "lucide-react";
import {
  useSchoolData, ExamType, SubjectMark,
  DEFAULT_SUBJECTS_BY_CLASS, GRADE_SUBJECTS_BY_CLASS, SUBJECT_GRADES, getSubjectGrade,
  ClassItem,
} from "@/context/SuperAdminDataContext";
import { HallTicketTab } from "@/components/super-admin/HallTicketTab";
import { ReportCardTab } from "@/components/super-admin/ReportCardTab";
import { useConfirm } from "@/context/ConfirmContext";

// Handles both "YYYY-MM-DD" and "2026-04-30T18:30:00.000Z" from DB
function fmtDate(d: string) {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" });
}
// Strips seconds from "09:00:00" → "09:00"
function fmtTime(t: string) {
  if (!t) return "—";
  return t.slice(0, 5); // "09:00:00" → "09:00", "09:00" stays "09:00"
}

// The core FA/SA formative-summative cycle — permanent exam types that can't be
// renamed or deleted (mirrors the server-side guard in exam-types/route.ts).
const DEFAULT_EXAM_TYPES = ["FA-1", "FA-2", "SA-1", "FA-3", "FA-4", "SA-2"];

const EXAM_TYPE_COLORS: Record<string,string> = {
  "FA-1":  "bg-blue-100 text-blue-700 border-blue-300",
  "FA-2":  "bg-indigo-100 text-indigo-700 border-indigo-300",
  "SA-1":  "bg-amber-100 text-amber-700 border-amber-300",
  "FA-3":  "bg-cyan-100 text-cyan-700 border-cyan-300",
  "FA-4":  "bg-teal-100 text-teal-700 border-teal-300",
  "SA-2":  "bg-orange-100 text-orange-700 border-orange-300",
  "State Level Preparatory":"bg-rose-100 text-rose-700 border-rose-300",
  "District Level":          "bg-purple-100 text-purple-700 border-purple-300",
  "Taluk Level":             "bg-pink-100 text-pink-700 border-pink-300",
  "College Level-1":         "bg-teal-100 text-teal-700 border-teal-300",
  "College Level-2":         "bg-cyan-100 text-cyan-700 border-cyan-300",
  "College Level-3":         "bg-emerald-100 text-emerald-700 border-emerald-300",
};

const GRADE_COLORS: Record<string,string> = {
  "A+":"bg-emerald-100 text-emerald-700",
  "A":"bg-green-100 text-green-700",
  "B+":"bg-teal-100 text-teal-700",
  "B":"bg-blue-100 text-blue-700",
  "C+":"bg-amber-100 text-amber-700",
  "C":"bg-red-100 text-red-700",
};

// Old numeric grade system kept for backward compat in Results tab
function getNumericGrade(pct: number): string {
  return overallGradeOf(pct);   // the scale lives in config/school.config.ts
}
const NUMERIC_GRADE_COLOR: Record<string,string> = {
  A1:"bg-emerald-100 text-emerald-700",A2:"bg-green-100 text-green-700",
  B1:"bg-teal-100 text-teal-700",B2:"bg-blue-100 text-blue-700",
  C1:"bg-indigo-100 text-indigo-700",C2:"bg-purple-100 text-purple-700",
  D:"bg-amber-100 text-amber-700",E:"bg-red-100 text-red-700",
};

// ── TimetableTab ──────────────────────────────────────────────────────────────
type TimetableEntry = { subject: string; date: string; startTime: string; endTime: string; oralStartTime?: string; oralEndTime?: string; maxMarks: number; maxOral?: number; maxWritten?: number; isGrade?: boolean };
type ExamMode = "written" | "oral_written";

// Subject | Oral marks | Written marks | Total | Date | Start | End | Oral start | Oral end | remove
const ENTRY_COLS = "minmax(130px,1.6fr) 84px 84px 84px minmax(135px,1.3fr) 188px 188px 188px 188px 36px";
const TIME_INPUT_CLS = "px-2 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 disabled:bg-gray-50 disabled:text-gray-300";
const DASH_CELL = "flex items-center justify-center px-2 py-2 text-sm text-gray-300 bg-gray-50 border border-gray-100 rounded-lg select-none";

// Header + one row per subject, shared by the create and edit forms.
// Oral subjects (exam is Oral + Written and the subject's Oral flag is Yes) fill Oral marks and Written marks and the
// Total column is calculated; other subjects type their Total directly; grade subjects have no marks.
function EntryRows({ entries, mode, oralSubjects, minDate, maxDate, ring, onUpdate, onRemove }: {
  entries: TimetableEntry[]; mode: ExamMode; oralSubjects: string[]; minDate: string; maxDate: string;
  ring: string; onUpdate: (i: number, key: string, val: string | number) => void; onRemove: (i: number) => void;
}) {
  // plain text boxes (no up/down arrows): digits only, at most 125; an emptied box stays empty (0) until Save asks for it
  const num = (v: string) => { const d = v.replace(/[^0-9]/g, "").slice(0, 3); return d === "" ? 0 : Math.min(125, Number(d)); };
  const head = "px-1 truncate whitespace-nowrap";
  return (
    <>
      {entries.length > 0 && (
        <div className="grid gap-2 mb-1 text-xs font-semibold text-gray-400 uppercase tracking-wide" style={{ gridTemplateColumns: ENTRY_COLS }}>
          <span className={head}>Subject</span><span className={`${head} text-center`}>Oral</span><span className={`${head} text-center`}>Written</span><span className={`${head} text-center`}>Total</span>
          <span className={head}>Date</span><span className={head}>Start</span><span className={head}>End</span>
          <span className={head}>Oral Start</span><span className={head}>Oral End</span><span />
        </div>
      )}
      <div className="space-y-2">
        {entries.map((entry, i) => {
          const oral = isOralEntry(entry, mode, oralSubjects);
          const markInput = "w-full text-center font-semibold " + TIME_INPUT_CLS + " " + ring;
          return (
            <div key={i} className="grid gap-2 items-center" style={{ gridTemplateColumns: ENTRY_COLS }}>
              <div title={entry.subject} className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg font-semibold text-gray-700 truncate">{entry.subject}</div>
              {entry.isGrade ? (
                <>
                  <div className={DASH_CELL}>—</div><div className={DASH_CELL}>—</div>
                  <div className="flex items-center justify-center px-2 py-2 text-xs font-bold text-purple-700 bg-purple-50 border border-purple-200 rounded-lg">Grade</div>
                </>
              ) : oral ? (
                <>
                  <input type="text" inputMode="numeric" autoComplete="off" maxLength={3} aria-label={`${entry.subject} oral marks`} value={entry.maxOral ? entry.maxOral : ""} placeholder="0"
                    onChange={e => onUpdate(i, "maxOral", num(e.target.value))} className={markInput} />
                  <input type="text" inputMode="numeric" autoComplete="off" maxLength={3} aria-label={`${entry.subject} written marks`} value={entry.maxWritten ? entry.maxWritten : ""} placeholder="0"
                    onChange={e => onUpdate(i, "maxWritten", num(e.target.value))} className={markInput} />
                  <div className="flex items-center justify-center px-2 py-2 text-sm font-black text-gray-800 bg-gray-50 border border-gray-200 rounded-lg">
                    {(entry.maxOral || 0) + (entry.maxWritten || 0)}
                  </div>
                </>
              ) : (
                <>
                  <div className={DASH_CELL}>—</div><div className={DASH_CELL}>—</div>
                  <input type="text" inputMode="numeric" autoComplete="off" maxLength={3} aria-label={`${entry.subject} total marks`} value={entry.maxMarks ? entry.maxMarks : ""} placeholder="0"
                    onChange={e => onUpdate(i, "maxMarks", num(e.target.value))} className={markInput} />
                </>
              )}
              <input type="date" value={entry.date} onChange={e => onUpdate(i, "date", e.target.value)}
                min={minDate || undefined} max={maxDate || undefined}
                className={`${TIME_INPUT_CLS} ${ring} px-3`} />
              <TimeInput12 label={`Start time ${i + 1}`} value={entry.startTime} onChange={v => onUpdate(i, "startTime", v)} className={ring} />
              <TimeInput12 label={`End time ${i + 1}`} value={entry.endTime} onChange={v => onUpdate(i, "endTime", v)} className={ring} />
              <TimeInput12 label={`Oral start time ${i + 1}`} value={oral ? (entry.oralStartTime ?? "") : ""} disabled={!oral}
                onChange={v => onUpdate(i, "oralStartTime", v)} className={ring} />
              <TimeInput12 label={`Oral end time ${i + 1}`} value={oral ? (entry.oralEndTime ?? "") : ""} disabled={!oral}
                onChange={v => onUpdate(i, "oralEndTime", v)} className={ring} />
              <button onClick={() => onRemove(i)} className="flex items-center justify-center p-2 text-red-400 hover:bg-red-50 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

const isOralEntry = (e: { subject: string; isGrade?: boolean }, mode: ExamMode, oralSubjects: string[]) =>
  mode === "oral_written" && !e.isGrade && oralSubjects.includes(e.subject);

// What is sent to the server: the total is always oral + written for oral subjects; oral data is dropped otherwise
function finalizeEntry(e: TimetableEntry, i: number, mode: ExamMode, oralSubjects: string[]) {
  const oral = isOralEntry(e, mode, oralSubjects);
  return {
    id: i + 1, ...e,
    maxMarks: e.isGrade ? 0 : oral ? (e.maxOral || 0) + (e.maxWritten || 0) : e.maxMarks,
    maxOral: oral ? e.maxOral : undefined,
    maxWritten: oral ? e.maxWritten : undefined,
    oralStartTime: oral ? e.oralStartTime : "",
    oralEndTime: oral ? e.oralEndTime : "",
  };
}

// Exam type choice shown when creating or editing a timetable
function ExamModePicker({ value, onChange, ring }: { value: ExamMode; onChange: (m: ExamMode) => void; ring: string }) {
  const opt = (m: ExamMode, label: string) => (
    <label className={`flex-1 flex items-center gap-2 px-3 py-2.5 border rounded-xl cursor-pointer text-sm font-semibold ${value === m ? ring : "border-gray-200 text-gray-600"}`}>
      <input type="radio" checked={value === m} onChange={() => onChange(m)} /> {label}
    </label>
  );
  return (
    <div className="md:col-span-2">
      <label className="block text-xs font-semibold text-gray-500 mb-1.5">Exam Format *</label>
      <div className="flex gap-3">{opt("written", "Written only")}{opt("oral_written", "Oral + Written")}</div>
      {value === "oral_written" && <p className="text-xs text-gray-400 mt-1">Subjects marked Oral = Yes get separate Oral and Written marks; the total is calculated automatically.</p>}
    </div>
  );
}

function TimetableTab({ restrictToClasses, readOnlyTabs = false }: { restrictToClasses?: string[]; readOnlyTabs?: boolean } = {}) {
  const { timetables, addTimetable, updateTimetable, deleteTimetable, markTimetableComplete, subjectsByClass, gradeSubjectsByClass, oralSubjects, classList, examTypesList, institutionName, currentUser } = useSchoolData();
  const confirm = useConfirm();
  const visibleClassList = useMemo(
    () => restrictToClasses ? classList.filter((c: ClassItem) => restrictToClasses.includes(c.id)) : classList,
    [classList, restrictToClasses]
  );

  // ── Filter ─────────────────────────────────────────────────────────────────
  const [filterExamType, setFilterExamType] = useState("All");
  const [filterClass,    setFilterClass]    = useState("All");

  // ── Create form ────────────────────────────────────────────────────────────
  const [showCreate, setShowCreate] = useState(false);
  const [examType,   setExamType]   = useState<ExamType|"">("");
  const [examMode,   setExamMode]   = useState<ExamMode>("written");
  const [classId,    setClassId]    = useState("");
  const [section,    setSection]    = useState("");
  const [startDate,  setStartDate]  = useState("");
  const [endDate,    setEndDate]    = useState("");
  const [entries,    setEntries]    = useState<TimetableEntry[]>([]);
  const [extraSubject, setExtraSubject] = useState("");
  const [error,      setError]      = useState("");
  const [saved,      setSaved]      = useState(false);

  // ── Edit form ──────────────────────────────────────────────────────────────
  const [showEdit,      setShowEdit]      = useState(false);
  const [editingTt,     setEditingTt]     = useState<any>(null);
  const [eExamType,     setEExamType]     = useState<ExamType|"">("");
  const [eExamMode,     setEExamMode]     = useState<ExamMode>("written");
  const [eClassId,      setEClassId]      = useState("");
  const [eSection,      setESection]      = useState("");
  const [eStartDate,    setEStartDate]    = useState("");
  const [eEndDate,      setEEndDate]      = useState("");
  const [eEntries,      setEEntries]      = useState<TimetableEntry[]>([]);
  const [eExtraSubject, setEExtraSubject] = useState("");
  const [eError,        setEError]        = useState("");
  const [eSaved,        setESaved]        = useState(false);

  // ── Derived ────────────────────────────────────────────────────────────────
  const classConfig    = classList.find((c: ClassItem) => c.id === classId);
  const baseSubjects   = useMemo(() => subjectsByClass[classId]  || [], [classId,  subjectsByClass]);
  const gradeSubjSet   = useMemo(() => new Set(gradeSubjectsByClass[classId]  || []), [classId,  gradeSubjectsByClass]);
  const usedSubjects   = useMemo(() => [...new Set(entries.map(e => e.subject).filter(Boolean))],  [entries]);

  const eClassConfig   = classList.find((c: ClassItem) => c.id === eClassId);
  const eBaseSubjects  = useMemo(() => subjectsByClass[eClassId] || [], [eClassId, subjectsByClass]);
  const eGradeSubjSet  = useMemo(() => new Set(gradeSubjectsByClass[eClassId] || []), [eClassId, gradeSubjectsByClass]);
  const eUsedSubjects  = useMemo(() => [...new Set(eEntries.map(e => e.subject).filter(Boolean))], [eEntries]);

  const filteredTimetables = useMemo(() =>
    timetables.filter(tt => {
      if (filterExamType !== "All" && tt.examName !== filterExamType) return false;
      if (filterClass    !== "All" && (tt.classNum || "").split("-")[0] !== filterClass) return false;
      return true;
    }),
    [timetables, filterExamType, filterClass]
  );

  const downloadPDF = async () => {
    if (filteredTimetables.length === 0) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = 210;
    const margin = 14;
    const contentW = pageW - margin * 2;
    let y = margin;

    const newPage = () => { doc.addPage(); y = margin; };
    const checkY = (need: number) => { if (y + need > 282) newPage(); };

    filteredTimetables.forEach((tt, idx) => {
      if (idx > 0) newPage();

      // ── School / title ───────────────────────────────────────────────────
      doc.setFontSize(13);
      doc.setFont("helvetica", "bold");
      doc.text(institutionName || "School", pageW / 2, y, { align: "center" });
      y += 6;
      doc.setFontSize(10);
      doc.text("Exam Timetable", pageW / 2, y, { align: "center" });
      y += 7;

      // ── Meta row ─────────────────────────────────────────────────────────
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text(`Exam: ${tt.examName}`, margin, y);
      doc.text(`Class: ${tt.classNum}`, margin + 90, y);
      y += 5;
      doc.text(`Period: ${fmtDate(tt.startDate)} – ${fmtDate(tt.endDate)}`, margin, y);
      doc.text(`Status: ${tt.isCompleted ? "Completed" : "Upcoming"}`, margin + 90, y);
      y += 6;

      // ── Divider ──────────────────────────────────────────────────────────
      doc.setLineWidth(0.4);
      doc.line(margin, y, pageW - margin, y);
      y += 4;

      // ── Table header ─────────────────────────────────────────────────────
      const cols = [
        { label: "Subject",   x: margin,       w: 68 },
        { label: "Max Marks", x: margin + 68,  w: 24 },
        { label: "Date",      x: margin + 92,  w: 42 },
        { label: "Start",     x: margin + 134, w: 22 },
        { label: "End",       x: margin + 156, w: 22 },
      ];
      const rowH = 7;
      doc.setFillColor(30, 40, 80);
      doc.rect(margin, y, contentW, rowH, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      cols.forEach(col => doc.text(col.label, col.x + 2, y + 5));
      doc.setTextColor(0, 0, 0);
      y += rowH;

      // ── Table rows ────────────────────────────────────────────────────────
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      tt.entries.forEach((e, i) => {
        checkY(rowH);
        if (i % 2 === 1) {
          doc.setFillColor(245, 247, 255);
          doc.rect(margin, y, contentW, rowH, "F");
        }
        const maxMarks = (e as any).maxMarks ?? 100;
        doc.text(e.subject,                   cols[0].x + 2, y + 5);
        doc.text(String(maxMarks),             cols[1].x + 2, y + 5);
        doc.text(fmtDate(e.date),              cols[2].x + 2, y + 5);
        doc.text(formatTime12(e.startTime ?? "") || "—", cols[3].x + 2, y + 5);
        doc.text(formatTime12(e.endTime ?? "") || "—", cols[4].x + 2, y + 5);
        y += rowH;
      });

      // ── Bottom border ────────────────────────────────────────────────────
      doc.setLineWidth(0.4);
      doc.line(margin, y, pageW - margin, y);
    });

    const label = [
      filterExamType !== "All" ? filterExamType : "",
      filterClass    !== "All" ? `Class${filterClass}` : "",
    ].filter(Boolean).join("_") || "all";
    doc.save(`timetable_${label}.pdf`);
  };

  const makeEntry = (subj: string, gradeSet?: Set<string>): TimetableEntry => {
    const ig = gradeSet ? gradeSet.has(subj) : false;
    return { subject: subj, date: "", startTime: "09:00", endTime: "12:00", maxMarks: ig ? 0 : 100, isGrade: ig };
  };

  // ── Create helpers ─────────────────────────────────────────────────────────
  const addEntryForSubject = (subj: string) => setEntries(prev => [...prev, makeEntry(subj, gradeSubjSet)]);
  const removeEntry = (i: number) => setEntries(prev => prev.filter((_, idx) => idx !== i));
  const updateEntry = (i: number, key: string, val: string | number) =>
    setEntries(prev => prev.map((e, idx) => idx === i ? { ...e, [key]: val } : e));
  const addExtraSubject = () => {
    const s = extraSubject.trim();
    if (!s) return;
    setEntries(prev => [...prev, makeEntry(s, gradeSubjSet)]);
    setExtraSubject("");
  };
  const resetForm = () => {
    setExamType(""); setExamMode("written"); setClassId(""); setSection("");
    setStartDate(""); setEndDate(""); setEntries([]); setExtraSubject(""); setError("");
  };
  const handleClassChange = (newClassId: string) => {
    setClassId(newClassId);
    setSection("");
    if (newClassId) {
      const subs = subjectsByClass[newClassId] || [];
      const gs   = new Set(gradeSubjectsByClass[newClassId] || []);
      setEntries(subs.map(s => makeEntry(s, gs)));
    } else {
      setEntries([]);
    }
  };
  const handleCreate = async () => {
    if (!examType)  { setError("Select an exam type"); return; }
    if (!classId)   { setError("Select a class"); return; }
    if (!section)   { setError("Select a section"); return; }
    if (!startDate || !endDate) { setError("Start and end dates are required"); return; }
    if (entries.length === 0)   { setError("Add at least one subject"); return; }
    if (entries.some(e => !e.date)) { setError("All subjects need an exam date"); return; }
    const bad = entries.find(e => isOralEntry(e, examMode, oralSubjects) && !((e.maxOral ?? 0) >= 1 && (e.maxWritten ?? 0) >= 1));
    if (bad) { setError(`Enter both Oral and Written marks for ${bad.subject}`); return; }
    // the Total box can be emptied while typing: it must hold a number before saving
    const noTotal = entries.find(e => !e.isGrade && !isOralEntry(e, examMode, oralSubjects) && !((e.maxMarks ?? 0) >= 1));
    if (noTotal) { setError(`Enter the marks for ${noTotal.subject}`); return; }
    if (!(await confirm("Create this exam timetable?"))) return;
    setError("");
    const classNum = section === "All" ? classId : `${classId}-${section}`;
    addTimetable({
      examName: examType as ExamType,
      examMode,
      scope: "class",
      classNum,
      startDate, endDate,
      entries: entries.filter(e => e.subject && e.date).map((e, i) => finalizeEntry(e, i, examMode, oralSubjects)),
      createdBy: currentUser.name,
    } as any);
    setSaved(true);
    setTimeout(() => { setSaved(false); setShowCreate(false); resetForm(); }, 1500);
  };

  // ── Edit helpers ───────────────────────────────────────────────────────────
  const addEEntry = (subj: string) => setEEntries(prev => [...prev, makeEntry(subj, eGradeSubjSet)]);
  const removeEEntry = (i: number) => setEEntries(prev => prev.filter((_, idx) => idx !== i));
  const updateEEntry = (i: number, key: string, val: string | number) =>
    setEEntries(prev => prev.map((e, idx) => idx === i ? { ...e, [key]: val } : e));
  const addEExtraSubject = () => {
    const s = eExtraSubject.trim();
    if (!s) return;
    setEEntries(prev => [...prev, makeEntry(s, eGradeSubjSet)]);
    setEExtraSubject("");
  };
  const startEdit = (tt: any) => {
    const parts = (tt.classNum || "").split("-");
    const cls   = parts[0] || "";
    const sec   = parts.length > 1 ? parts.slice(1).join("-") : "All";
    setEditingTt(tt);
    setEExamType(tt.examName as ExamType);
    setEExamMode(tt.examMode === "oral_written" ? "oral_written" : "written");
    setEClassId(cls);
    setESection(sec);
    setEStartDate((tt.startDate || "").split("T")[0]);
    setEEndDate((tt.endDate || "").split("T")[0]);
    const editGradeSet = new Set(gradeSubjectsByClass[parts[0] || ""] || []);
    setEEntries(tt.entries.map((e: any) => {
      const ig = editGradeSet.has(e.subject);
      return {
        subject:   e.subject,
        date:      (e.date || "").split("T")[0],
        startTime: fmtTime(e.startTime || "09:00"),
        endTime:   fmtTime(e.endTime   || "12:00"),
        oralStartTime: e.oralStartTime ? fmtTime(e.oralStartTime) : "",
        oralEndTime:   e.oralEndTime   ? fmtTime(e.oralEndTime)   : "",
        maxOral:       e.maxOral ?? undefined,
        maxWritten:    e.maxWritten ?? undefined,
        maxMarks:  ig ? 0 : (e.maxMarks ?? 100),
        isGrade:   ig,
      };
    }));
    setEError(""); setESaved(false);
    setShowEdit(true);
  };
  const handleUpdate = async () => {
    if (!eExamType) { setEError("Select an exam type"); return; }
    if (!eClassId)  { setEError("Select a class"); return; }
    if (!eSection)  { setEError("Select a section"); return; }
    if (!eStartDate || !eEndDate) { setEError("Start and end dates are required"); return; }
    if (eEntries.length === 0)    { setEError("Add at least one subject"); return; }
    if (eEntries.some(e => !e.date)) { setEError("All subjects need an exam date"); return; }
    const bad = eEntries.find(e => isOralEntry(e, eExamMode, oralSubjects) && !((e.maxOral ?? 0) >= 1 && (e.maxWritten ?? 0) >= 1));
    if (bad) { setEError(`Enter both Oral and Written marks for ${bad.subject}`); return; }
    // the Total box can be emptied while typing: it must hold a number before saving
    const noTotal = eEntries.find(e => !e.isGrade && !isOralEntry(e, eExamMode, oralSubjects) && !((e.maxMarks ?? 0) >= 1));
    if (noTotal) { setEError(`Enter the marks for ${noTotal.subject}`); return; }
    if (!(await confirm("Save changes to this exam timetable?"))) return;
    setEError("");
    const classNum = eSection === "All" ? eClassId : `${eClassId}-${eSection}`;
    updateTimetable(editingTt.id, {
      examName:  eExamType as ExamType,
      examMode:  eExamMode,
      classNum,
      startDate: eStartDate,
      endDate:   eEndDate,
      entries:   eEntries.filter(e => e.subject && e.date).map((e, i) => finalizeEntry(e, i, eExamMode, oralSubjects)),
    });
    setESaved(true);
    setTimeout(() => { setESaved(false); setShowEdit(false); setEditingTt(null); }, 1500);
  };

  return (
    <div className="space-y-5">
      {/* Header row: filters + actions */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-semibold text-gray-600">{filteredTimetables.length} timetable(s)</p>
          {/* Exam type filter */}
          <select value={filterExamType} onChange={e => setFilterExamType(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
            <option value="All">All Exam Types</option>
            {examTypesList.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          {/* Class filter */}
          <select value={filterClass} onChange={e => setFilterClass(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
            <option value="All">All Classes</option>
            {visibleClassList.map((c: ClassItem) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          {/* no timetable PDF here: the Hall Tickets tab prints the timetable for each student */}
          {!readOnlyTabs && (
            <button onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-sm font-semibold transition-colors">
              <Plus className="w-4 h-4" /> Add Timetable
            </button>
          )}
        </div>
      </div>

      {filteredTimetables.length === 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-16">
          <CalendarDays className="w-10 h-10 text-gray-200 mb-3" />
          <p className="text-gray-400 text-sm">No exam timetables yet</p>
        </div>
      )}

      {filteredTimetables.map(tt => (
        <div key={tt.id} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3 flex-wrap">
              <span className={`text-xs px-2.5 py-1 rounded-full font-bold border ${EXAM_TYPE_COLORS[tt.examName] ?? "bg-gray-100 text-gray-600 border-gray-200"}`}>
                {tt.examName}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-700 font-semibold">Class {tt.classNum}</span>
              <span className="text-xs text-gray-400">{fmtDate(tt.startDate)} – {fmtDate(tt.endDate)}</span>
              {tt.isCompleted
                ? <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold"><CheckCircle2 className="w-3 h-3" />Completed</span>
                : <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold"><Clock className="w-3 h-3" />Upcoming</span>
              }
            </div>
            {!readOnlyTabs && (
              tt.id < 0 ? (
                <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 text-gray-400 font-semibold">
                  <span className="w-3 h-3 border-2 border-gray-300 border-t-transparent rounded-full animate-spin" /> Saving…
                </span>
              ) : (
              <div className="flex items-center gap-2">
                {!tt.isCompleted ? (
                  <>
                    <button onClick={async () => { if (await confirm("Mark this exam timetable as complete?")) markTimetableComplete(tt.id, true); }}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Complete
                    </button>
                    <button onClick={() => startEdit(tt)} title="Edit timetable"
                      className="p-1.5 text-cyan-500 hover:bg-cyan-50 rounded-lg transition-colors">
                      <Pencil className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <button onClick={async () => { if (await confirm("Reopen this exam timetable?")) markTimetableComplete(tt.id, false); }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg text-xs font-semibold">
                    Reopen
                  </button>
                )}
                <button onClick={async () => { if (await confirm("Delete this exam timetable?", { danger: true, confirmLabel: "Delete" })) deleteTimetable(tt.id); }} className="p-1.5 text-red-400 hover:bg-red-50 rounded-lg">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              )
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead><tr className="border-b border-gray-100 bg-gray-50">
                {["Subject","Oral","Written","Total","Date","Written Time","Oral Time"].map(h => (
                  <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-gray-500 whitespace-nowrap">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {tt.entries.map((e, idx) => {
                  const ttClass = (tt.classNum || "").split("-")[0];
                  const isGradeSub = (gradeSubjectsByClass[ttClass] || []).includes(e.subject);
                  return (
                  <tr key={idx} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-4 py-2.5 font-semibold text-gray-800">{e.subject}</td>
                    {isGradeSub ? (
                      <>
                        <td className="px-4 py-2.5 text-gray-300">—</td>
                        <td className="px-4 py-2.5 text-gray-300">—</td>
                        <td className="px-4 py-2.5"><span className="text-xs font-bold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">Grade</span></td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-2.5 text-gray-600">{e.maxOral != null ? e.maxOral : <span className="text-gray-300">—</span>}</td>
                        <td className="px-4 py-2.5 text-gray-600">{e.maxWritten != null ? e.maxWritten : <span className="text-gray-300">—</span>}</td>
                        <td className="px-4 py-2.5 text-gray-600">{(e as any).maxMarks ?? 100}</td>
                      </>
                    )}
                    <td className="px-4 py-2.5 text-gray-600">{fmtDate(e.date)}</td>
                    <td className="px-4 py-2.5 text-gray-600">{formatTime12(e.startTime ?? "") || "—"} – {formatTime12(e.endTime ?? "") || "—"}</td>
                    <td className="px-4 py-2.5 text-gray-600">{e.oralStartTime && e.oralEndTime ? `${formatTime12(e.oralStartTime)} – ${formatTime12(e.oralEndTime)}` : "—"}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* ── Create modal ─────────────────────────────────────────────────────── */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col">
            <div className="bg-gradient-to-r from-cyan-700 to-cyan-600 rounded-t-2xl px-6 py-4 text-white flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2"><CalendarDays className="w-5 h-5" /><p className="font-bold">Add Exam Timetable</p></div>
              <button onClick={() => { setShowCreate(false); resetForm(); }} className="p-1.5 hover:bg-white/10 rounded-lg"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" /> {error}
                </div>
              )}
              <div className="grid md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">Exam Type *</label>
                  <select value={examType} onChange={e => setExamType(e.target.value as ExamType)}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
                    <option value="">— Select exam type —</option>
                    {examTypesList.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <ExamModePicker value={examMode} onChange={setExamMode} ring="border-cyan-500 bg-cyan-50 text-cyan-800" />
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">Class *</label>
                  <select value={classId} onChange={e => handleClassChange(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
                    <option value="">— Select class —</option>
                    {visibleClassList.map((c: ClassItem) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">Section *</label>
                  <select value={section} onChange={e => setSection(e.target.value)}
                    disabled={!classId}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white disabled:bg-gray-50 disabled:text-gray-400">
                    <option value="">— Select section —</option>
                    <option value="All">All Sections</option>
                    {(classConfig?.sections ?? []).map((s: string) => <option key={s} value={s}>Section {s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">Start Date *</label>
                  <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-400" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">End Date *</label>
                  <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-400" />
                </div>
              </div>
              <div>
                <p className="text-sm font-black text-gray-700 mb-2">Subject Schedule</p>
                {baseSubjects.filter(s => !usedSubjects.includes(s)).length > 0 && (
                  <div className="mb-3 p-3 bg-cyan-50 border border-cyan-200 rounded-xl">
                    <p className="text-xs font-semibold text-cyan-700 mb-2">Click to add subject:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {baseSubjects.filter(s => !usedSubjects.includes(s)).map(s => (
                        <button key={s} onClick={() => addEntryForSubject(s)}
                          className="px-2.5 py-1 text-xs bg-white border border-cyan-300 text-cyan-700 rounded-lg hover:bg-cyan-100 font-semibold">
                          + {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <EntryRows entries={entries} mode={examMode} oralSubjects={oralSubjects} minDate={startDate} maxDate={endDate}
                  ring="focus:ring-cyan-400" onUpdate={updateEntry} onRemove={removeEntry} />
                <div className="mt-3 flex items-center gap-2">
                  <input value={extraSubject} onChange={e => setExtraSubject(e.target.value)}
                    placeholder="Add subject not in list…" onKeyDown={e => e.key === "Enter" && addExtraSubject()}
                    className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400" />
                  <button onClick={addExtraSubject}
                    className="flex items-center gap-1 px-3 py-2 bg-cyan-50 text-cyan-700 border border-cyan-200 rounded-lg text-sm font-semibold hover:bg-cyan-100">
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-3 flex-shrink-0">
              <button onClick={() => { setShowCreate(false); resetForm(); }}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-sm font-semibold">Cancel</button>
              <button onClick={handleCreate}
                className={`flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all ${saved ? "bg-emerald-500 text-white" : "bg-cyan-600 hover:bg-cyan-700 text-white"}`}>
                {saved ? <><Check className="w-4 h-4" />Saved!</> : <><Save className="w-4 h-4" />Save Timetable</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit modal (upcoming timetables only) ────────────────────────────── */}
      {showEdit && editingTt && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col">
            <div className="bg-gradient-to-r from-indigo-700 to-indigo-600 rounded-t-2xl px-6 py-4 text-white flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2"><Pencil className="w-5 h-5" /><p className="font-bold">Edit Exam Timetable</p></div>
              <button onClick={() => { setShowEdit(false); setEditingTt(null); }} className="p-1.5 hover:bg-white/10 rounded-lg"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {eError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" /> {eError}
                </div>
              )}
              <div className="grid md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">Exam Type *</label>
                  <select value={eExamType} onChange={e => setEExamType(e.target.value as ExamType)}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white">
                    <option value="">— Select exam type —</option>
                    {examTypesList.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <ExamModePicker value={eExamMode} onChange={setEExamMode} ring="border-indigo-500 bg-indigo-50 text-indigo-800" />
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">Class *</label>
                  <select value={eClassId} onChange={e => setEClassId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white">
                    <option value="">— Select class —</option>
                    {visibleClassList.map((c: ClassItem) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">Section *</label>
                  <select value={eSection} onChange={e => setESection(e.target.value)}
                    disabled={!eClassId}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white disabled:bg-gray-50 disabled:text-gray-400">
                    <option value="">— Select section —</option>
                    <option value="All">All Sections</option>
                    {(eClassConfig?.sections ?? []).map((s: string) => <option key={s} value={s}>Section {s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">Start Date *</label>
                  <input type="date" value={eStartDate} onChange={e => setEStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1.5">End Date *</label>
                  <input type="date" value={eEndDate} onChange={e => setEEndDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                </div>
              </div>
              <div>
                <p className="text-sm font-black text-gray-700 mb-2">Subject Schedule</p>
                {eBaseSubjects.filter(s => !eUsedSubjects.includes(s)).length > 0 && (
                  <div className="mb-3 p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                    <p className="text-xs font-semibold text-indigo-700 mb-2">Click to add subject:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {eBaseSubjects.filter(s => !eUsedSubjects.includes(s)).map(s => (
                        <button key={s} onClick={() => addEEntry(s)}
                          className="px-2.5 py-1 text-xs bg-white border border-indigo-300 text-indigo-700 rounded-lg hover:bg-indigo-100 font-semibold">
                          + {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <EntryRows entries={eEntries} mode={eExamMode} oralSubjects={oralSubjects} minDate={eStartDate} maxDate={eEndDate}
                  ring="focus:ring-indigo-400" onUpdate={updateEEntry} onRemove={removeEEntry} />
                <div className="mt-3 flex items-center gap-2">
                  <input value={eExtraSubject} onChange={e => setEExtraSubject(e.target.value)}
                    placeholder="Add subject not in list…" onKeyDown={e => e.key === "Enter" && addEExtraSubject()}
                    className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                  <button onClick={addEExtraSubject}
                    className="flex items-center gap-1 px-3 py-2 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-sm font-semibold hover:bg-indigo-100">
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-3 flex-shrink-0">
              <button onClick={() => { setShowEdit(false); setEditingTt(null); }}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-sm font-semibold">Cancel</button>
              <button onClick={handleUpdate}
                className={`flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all ${eSaved ? "bg-emerald-500 text-white" : "bg-indigo-600 hover:bg-indigo-700 text-white"}`}>
                {eSaved ? <><Check className="w-4 h-4" />Saved!</> : <><Save className="w-4 h-4" />Update Timetable</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── MarksTab ──────────────────────────────────────────────────────────────────
function MarksTab({ restrictToClasses, actingAsTeacherId }: { restrictToClasses?: string[]; actingAsTeacherId?: number } = {}) {
  const { students, subjectsByClass, gradeSubjectsByClass, subjectMaxMarksByClass,
          examMarks, addExamMark, updateExamMark, sendMarksToParent, timetables, classList, academicYear, currentUser,
          academicScopeOf } = useSchoolData();
  const confirm = useConfirm();
  const visibleClassList = useMemo(
    () => restrictToClasses ? classList.filter((c: ClassItem) => restrictToClasses.includes(c.id)) : classList,
    [classList, restrictToClasses]
  );
  const [selectedClass,   setSelectedClass]   = useState(restrictToClasses?.[0] ?? "1");
  const [selectedSection, setSelectedSection] = useState("A");
  const [selectedTtId,    setSelectedTtId]    = useState<number|null>(null);
  const [sheet, setSheet] = useState<Record<number, Record<string,string>>>({});
  const [saved, setSaved] = useState(false);
  // True while the sheet holds typing that has not been saved. A background refresh of the stored marks (the app reloads
  // its data every minute) must never replace what the teacher is typing.
  const dirtyRef = useRef(false);
  const lastKeyRef = useRef("");

  const classConfig = classList.find((c: ClassItem) => c.id === selectedClass);
  const sections    = classConfig?.sections ?? ["A"];

  // Only completed timetables
  const completedTimetables = useMemo(()=>timetables.filter(t=>t.isCompleted), [timetables]);

  // Timetables relevant to the selected class/section
  const relevantTimetables = useMemo(()=>completedTimetables.filter(tt=>{
    if (tt.scope==="school") return true;
    if (tt.scope==="class") {
      const [cls, sec] = (tt.classNum||"").split("-");
      if (cls !== selectedClass) return false;
      // No section part means "All Sections" — matches any section
      return !sec || sec === selectedSection;
    }
    if (tt.scope==="range") return false;
    return false;
  }), [completedTimetables, selectedClass, selectedSection]);

  const selectedTt = useMemo(()=>completedTimetables.find(t=>t.id===selectedTtId)||null, [completedTimetables,selectedTtId]);

  // Pre-populate sheet from DB whenever the user switches exam / class / section
  useEffect(() => {
    const key = `${selectedTtId}|${selectedClass}|${selectedSection}`;
    const selectionChanged = key !== lastKeyRef.current;
    lastKeyRef.current = key;
    if (selectionChanged) dirtyRef.current = false;
    if (!selectionChanged && dirtyRef.current) return;      // unsaved typing stays as it is
    if (!selectedTt) { setSheet({}); setSaveValidationError(""); return; }
    const examType = selectedTt.examName;
    const newSheet: Record<number, Record<string, string>> = {};
    // classStudents aren't stable here yet, so filter inline.
    // Navodaya-flagged students follow the Navodaya class for academics.
    const relevantStudents = students.filter(s => {
      const sc = academicScopeOf(s);
      return sc.classId === selectedClass && sc.section === selectedSection;
    });
    relevantStudents.forEach(student => {
      const mark = examMarks.find(m =>
        m.studentId    === student.id   &&
        m.examType     === examType     &&
        m.classId      === selectedClass &&
        m.section      === selectedSection &&
        m.academicYear === academicYear
      );
      if (!mark) return;
      const map: Record<string, string> = {};
      (mark.subjects ?? (mark as any).subjectMarks ?? []).forEach((sm: any) => {
        const split = sm.maxOral != null && sm.maxWritten != null && !(sm.isGradeSubject || sm.grade != null);
        if (split) {
          // oral + written: each box on its own; Ab where that part was absent (both Ab = absent for the subject)
          const both = !!sm.absent && !sm.absentOral && !sm.absentWritten;   // saved before parts had their own Ab
          map[`${sm.subject}::o`] = sm.absentOral || both ? ABSENT : String(sm.obtainedOral ?? 0);
          map[`${sm.subject}::w`] = sm.absentWritten || both ? ABSENT : String(sm.obtainedWritten ?? 0);
        } else if (sm.absent && !(sm.isGradeSubject || sm.grade != null)) {
          map[sm.subject] = ABSENT;                                                     // "Ab": absent
        } else if (sm.isGradeSubject || sm.grade != null) {
          map[sm.subject] = sm.grade ?? "";
        } else if (sm.obtainedMarks != null) {
          map[sm.subject] = String(sm.obtainedMarks);
        }
      });
      if (Object.keys(map).length > 0) newSheet[student.id] = map;
    });
    setSheet(newSheet);
    setSaveValidationError("");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTtId, selectedClass, selectedSection, examMarks]);

  // Subjects come from the timetable entries (the subjects that were in the exam)
  const allSubjects = useMemo(()=>{
    if (!selectedTt) return subjectsByClass[selectedClass] || [];
    return [...new Set(selectedTt.entries.map(e=>e.subject).filter(Boolean))];
  }, [selectedTt, selectedClass, subjectsByClass]);

  const gradeSubjects = useMemo(()=>gradeSubjectsByClass[selectedClass]||[],[gradeSubjectsByClass, selectedClass]);

  const getMaxMarks = (subj: string) => {
    if (selectedTt) {
      const entry = selectedTt.entries.find((e: any) => e.subject === subj);
      if (entry != null && (entry as any).maxMarks != null) return (entry as any).maxMarks as number;
    }
    return (subjectMaxMarksByClass[selectedClass] || {})[subj] ?? 100;
  };

  // Oral + written subjects: the exam is Oral + Written and the timetable entry carries the split.
  // Their cells live in the sheet under "<subject>::o" and "<subject>::w"; everything else under "<subject>".
  const entryOf = (subj: string) => selectedTt?.entries.find((e: any) => e.subject === subj) as any;
  const isOral = (subj: string) => {
    const e = entryOf(subj);
    return !!selectedTt && selectedTt.examMode === "oral_written" && !gradeSubjects.includes(subj) && e?.maxOral != null && e?.maxWritten != null;
  };
  const getMaxPart = (subj: string, part: "o" | "w") => Number(entryOf(subj)?.[part === "o" ? "maxOral" : "maxWritten"] ?? 0);

  const classStudents = useMemo(()=>
    students.filter(s=>{const sc=academicScopeOf(s);return sc.classId===selectedClass&&sc.section===selectedSection;})
      .sort((a,b)=>(a.rollNo??'').localeCompare(b.rollNo??'',undefined,{numeric:true})),
    [students,selectedClass,selectedSection,academicScopeOf]
  );

  const [saveError, setSaveValidationError] = useState("");
  const partVal = (sid: number, subj: string, part: "o" | "w") => (sheet[sid] || {})[`${subj}::${part}`] ?? "";

  // What a teacher types in a marks box: digits with one decimal point (capped at the maximum), or "Ab" for absent
  // (cleanMark in src/lib/markInput.ts; typing "a" or "ab" in any case gives "Ab").

  const setPart = (studentId: number, subj: string, part: "o" | "w", val: string) => {
    const clamped = cleanMark(val, getMaxPart(subj, part));
    dirtyRef.current = true;
    // each box on its own: Ab in the oral box means absent for the oral only (the written mark still counts)
    setSheet(prev => ({ ...prev, [studentId]: { ...(prev[studentId] || {}), [`${subj}::${part}`]: clamped } }));
    setSaved(false);
    setSaveValidationError("");
  };

  const setCell = (studentId: number, subj: string, val: string) => {
    // grade subjects hold a grade letter; the others are cleaned and capped at the timetable's maximum
    const clamped = gradeSubjects.includes(subj) ? val : cleanMark(val, getMaxMarks(subj));
    dirtyRef.current = true;
    setSheet(prev => ({ ...prev, [studentId]: { ...(prev[studentId] || {}), [subj]: clamped } }));
    setSaved(false);
    setSaveValidationError("");
  };

  // "Send marks to Parent": office only (never a teacher). Enabled while any saved mark of this sheet is not yet sent / was edited since.
  const canSendToParent = !actingAsTeacherId;
  const unsentCount = selectedTt ? examMarks.filter(m => m.classId === selectedClass && m.section === selectedSection && m.examType === selectedTt.examName && m.academicYear === academicYear && m.unsent === 1 && m.id > 0).length : 0;
  const [sending, setSending] = useState(false);
  const handleSendToParent = async () => {
    if (!selectedTt || unsentCount === 0 || sending) return;
    if (!(await confirm(`Send ${selectedTt.examName} marks to the parents of ${unsentCount} student${unsentCount === 1 ? "" : "s"}? They will be notified.`))) return;
    setSending(true);
    try { await sendMarksToParent({ classId: selectedClass, section: selectedSection, examType: selectedTt.examName, academicYear }); }
    catch { /* the error is shown through saveError */ }
    finally { setSending(false); }
  };

  const handleSaveAll = async () => {
    if (!selectedTt) return;
    const examType = selectedTt.examName;

    // Validate: no marks-subject value may exceed its max
    for (const s of classStudents) {
      const subjMap = sheet[s.id] || {};
      for (const subj of allSubjects) {
        if (gradeSubjects.includes(subj)) continue;
        if (isOral(subj)) {
          for (const part of ["o", "w"] as const) {
            const rawP = subjMap[`${subj}::${part}`] ?? "";
            if (rawP === "" || isAbsentMark(rawP)) continue;
            const v = parseFloat(rawP);
            if (isNaN(v) || v < 0 || v > getMaxPart(subj, part)) {
              setSaveValidationError(`${part === "o" ? "Oral" : "Written"} marks for "${subj}" — ${s.name}: "${rawP}" is not between 0 and ${getMaxPart(subj, part)}`);
              return;
            }
          }
          continue;
        }
        const raw = subjMap[subj] ?? "";
        if (raw === "" || isAbsentMark(raw)) continue;
        const obtained = parseFloat(raw);
        const mm = getMaxMarks(subj);
        if (isNaN(obtained) || obtained < 0) {
          setSaveValidationError(`Invalid value for "${subj}" — ${s.name}: "${raw}"`);
          return;
        }
        if (obtained > mm) {
          setSaveValidationError(`"${subj}" for ${s.name}: ${obtained} exceeds max marks (${mm})`);
          return;
        }
      }
    }
    setSaveValidationError("");
    if (!(await confirm("Save exam marks for this class?"))) return;

    // Save each student's marks individually
    classStudents.forEach(s => {
      const subjMap = sheet[s.id] || {};
      const subjects: SubjectMark[] = [];

      for (const subj of allSubjects) {
        const isGrade = gradeSubjects.includes(subj);
        if (isOral(subj)) {
          const rawO = subjMap[`${subj}::o`] ?? "", rawW = subjMap[`${subj}::w`] ?? "";
          if (rawO === "" && rawW === "") continue;
          const mo = getMaxPart(subj, "o"), mw = getMaxPart(subj, "w");
          // "Ab" in a box: absent for that part only, counted as 0; both Ab = absent for the subject
          const aO = isAbsentMark(rawO), aW = isAbsentMark(rawW);
          const ob = aO ? 0 : Math.min(Math.max(parseFloat(rawO) || 0, 0), mo), wr = aW ? 0 : Math.min(Math.max(parseFloat(rawW) || 0, 0), mw);
          // totals are oral + written; the server recomputes them too
          subjects.push({ subject: subj, maxMarks: mo + mw, obtainedMarks: ob + wr, maxOral: mo, maxWritten: mw, obtainedOral: ob, obtainedWritten: wr,
            absentOral: aO, absentWritten: aW, ...(aO && aW ? { absent: true } : {}) });
          continue;
        }
        const raw = subjMap[subj] ?? "";
        if (raw === "") continue;

        if (isGrade) {
          subjects.push({ subject: subj, maxMarks: 0, obtainedMarks: 0, grade: raw, isGradeSubject: true, ...(isAbsentMark(raw) ? { absent: true } : {}) });
        } else if (isAbsentMark(raw)) {
          subjects.push({ subject: subj, maxMarks: getMaxMarks(subj), obtainedMarks: 0, absent: true });   // "Ab": counted as 0
        } else {
          const obtained = parseFloat(raw);
          if (isNaN(obtained) || obtained < 0) continue;
          const mm = getMaxMarks(subj);
          subjects.push({ subject: subj, maxMarks: mm, obtainedMarks: Math.min(obtained, mm) });
        }
      }

      // Look up by studentId + examType + class + section + year for correct per-student mapping
      const existing = examMarks.find(m =>
        m.studentId === s.id &&
        m.examType  === examType &&
        m.classId   === selectedClass &&
        m.section   === selectedSection &&
        m.academicYear === academicYear
      );

      // an existing record is always re-saved: a box that was emptied is left out, so its old mark is removed
      // (all boxes emptied = no marks for this exam any more)
      if (existing) updateExamMark(existing.id, subjects);
      else if (subjects.length === 0) return;
      else addExamMark({ studentId: s.id, classId: selectedClass, section: selectedSection, examType, academicYear, createdBy: currentUser.name, subjects }, actingAsTeacherId);
    });

    dirtyRef.current = false;
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const marksSubjects = allSubjects.filter(s=>!gradeSubjects.includes(s));
  const filledCells = classStudents.reduce((sum,s)=>{
    const sm = sheet[s.id]||{};
    return sum + allSubjects.filter(subj=>{
      if (isOral(subj)) return ((sm[`${subj}::o`]??"")!=="" || (sm[`${subj}::w`]??"")!=="");
      const v=(sm[subj]??"").trim(); return v!==""; }).length;
  }, 0);
  const totalCells = classStudents.length * allSubjects.length;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-3">
          <Trophy className="w-5 h-5 text-cyan-600" />
          <h3 className="font-black text-gray-800">Marks Entry Sheet</h3>
          <span className="text-xs text-gray-400">— select a completed exam timetable</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">Class</label>
            <select value={selectedClass} onChange={e=>{setSelectedClass(e.target.value);setSelectedSection(classList.find((c: ClassItem)=>c.id===e.target.value)?.sections[0]??"A");setSelectedTtId(null);}}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
              {visibleClassList.map((c: ClassItem)=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">Section</label>
            <select value={selectedSection} onChange={e=>{setSelectedSection(e.target.value);setSelectedTtId(null);}}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
              {sections.map(s=><option key={s} value={s}>Section {s}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">Exam (completed only)</label>
            <select value={selectedTtId??""} onChange={e=>setSelectedTtId(e.target.value?Number(e.target.value):null)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
              <option value="">— Select exam —</option>
              {relevantTimetables.map(tt=><option key={tt.id} value={tt.id}>{tt.examName} — {fmtDate(tt.startDate)} to {fmtDate(tt.endDate)}</option>)}
            </select>
          </div>
        </div>
        {relevantTimetables.length===0 && (
          <p className="mt-3 text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            No completed exams for this class/section. Mark a timetable as "Complete" in the Timetables tab first.
          </p>
        )}
        {selectedTt && classStudents.length > 0 && (
          <div className="mt-3 flex items-center gap-3 flex-wrap">
            <span className={`text-xs px-2.5 py-1 rounded-full font-semibold border ${EXAM_TYPE_COLORS["FA1"]}`}>{selectedTt.examName}</span>
            <span className="text-xs bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg">{classStudents.length} students</span>
            <span className="text-xs bg-cyan-50 text-cyan-700 px-3 py-1.5 rounded-lg">{filledCells}/{totalCells} cells filled</span>
            <span className="text-xs bg-blue-50 text-blue-600 px-3 py-1.5 rounded-lg">{marksSubjects.length} marks + {gradeSubjects.filter(s=>allSubjects.includes(s)).length} grade subjects</span>
            <div className="w-full sm:w-auto sm:ml-auto flex flex-col items-stretch sm:items-end gap-2">
              {saveError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{saveError}
                </p>
              )}
              <div className="flex gap-2">
                {canSendToParent && (
                  <button onClick={handleSendToParent} disabled={unsentCount === 0 || sending}
                    title={unsentCount === 0 ? "Nothing new to send: all saved marks are already with the parents" : `${unsentCount} student(s) with new or edited marks`}
                    className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed">
                    <Send className="w-4 h-4" />{sending ? "Sending…" : unsentCount === 0 ? "Sent to Parent" : "Send marks to Parent"}
                  </button>
                )}
                <button onClick={()=>{dirtyRef.current=false;setSheet({});setSaved(false);setSaveValidationError("");}} className="flex-1 sm:flex-none px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50">Clear All</button>
                <button onClick={handleSaveAll}
                  className={`flex-1 sm:flex-none justify-center px-5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 ${saved?"bg-emerald-500 text-white":"bg-cyan-600 hover:bg-cyan-700 text-white"}`}>
                  {saved ? <><Check className="w-4 h-4"/>Saved!</> : <><Save className="w-4 h-4"/>Save All Marks</>}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {!selectedTt ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-16">
          <CalendarDays className="w-10 h-10 text-gray-200 mb-3" />
          <p className="text-gray-400 text-sm">Select a completed exam above to enter marks</p>
        </div>
      ) : classStudents.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-16">
          <BookOpen className="w-10 h-10 text-gray-200 mb-3" />
          <p className="text-gray-400 text-sm">No students found for this class / section</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="bg-cyan-700 px-5 py-2.5 flex items-center justify-between text-white">
            <p className="font-semibold text-sm">{classConfig?.name} / Section {selectedSection} — {selectedTt.examName} · {academicYear}</p>
            <p className="text-cyan-200 text-xs hidden sm:block">Tab/Enter moves right; arrows move rows</p>
          </div>
          <div className="overflow-x-auto">
            <table className="text-xs border-collapse" style={{tableLayout:"fixed", width:`${150+allSubjects.reduce((w,sj)=>w+(isOral(sj)?176:112),0)+80+56+56}px`}}>
              <thead>
                <tr className="bg-gray-50 border-b-2 border-cyan-200">
                  <th className="px-2 py-2.5 text-gray-500 font-semibold sticky left-0 bg-gray-50 border-r border-gray-200 z-30 text-left w-[150px] min-w-[150px] max-w-[150px] overflow-hidden shadow-[2px_0_4px_-2px_rgba(0,0,0,0.15)]">Student</th>
                  {allSubjects.map(subj=>{
                    const isGrade = gradeSubjects.includes(subj);
                    const mm = getMaxMarks(subj);
                    const oral = isOral(subj);
                    return (
                      <th key={subj} className={`px-1 py-1.5 text-center border-l border-gray-200 overflow-hidden ${oral?"w-44":"w-28"}`}>
                        <p className={`font-black text-[11px] leading-tight truncate px-1 ${isGrade?"text-purple-700":"text-cyan-700"}`}>{subj}</p>
                        <p className="text-gray-400 font-normal text-[10px] truncate" title={isGrade?"Grade":oral?`Oral /${getMaxPart(subj,"o")} · Written /${getMaxPart(subj,"w")} · Total ${mm}`:`/${mm}`}>{isGrade?"Grade":oral?`Oral /${getMaxPart(subj,"o")} · Written /${getMaxPart(subj,"w")} · Total ${mm}`:`/${mm}`}</p>
                      </th>
                    );
                  })}
                  <th className="px-2 py-2.5 text-center text-gray-500 font-semibold border-l-2 border-cyan-200 w-20 text-[11px]">Total</th>
                  <th className="px-2 py-2.5 text-center text-gray-500 font-semibold border-l border-gray-200 w-14 text-[11px]">%</th>
                  <th className="px-2 py-2.5 text-center text-gray-500 font-semibold border-l border-gray-200 w-14 text-[11px]">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {classStudents.map((s,si)=>{
                  const subjVals = allSubjects.map(subj=>{
                    const isGrade = gradeSubjects.includes(subj);
                    const raw = (sheet[s.id]||{})[subj] ?? "";
                    const mm = getMaxMarks(subj);
                    if (isGrade) return {subj,raw,isGrade:true,valid:raw!==""};
                    if (isOral(subj)) {
                      const ro = partVal(s.id,subj,"o"), rw = partVal(s.id,subj,"w");
                      const aO = isAbsentMark(ro), aW = isAbsentMark(rw);
                      if (aO&&aW) return {subj,raw:ABSENT,num:0,isGrade:false,valid:true,mm,absent:true};   // absent for both parts
                      const any = ro!==""||rw!=="";
                      const no = aO?0:(parseFloat(ro)||0), nw = aW?0:(parseFloat(rw)||0);                  // an Ab part counts as 0
                      return {subj,raw:any?String(no+nw):"",num:no+nw,isGrade:false,valid:any&&no>=0&&nw>=0&&no<=getMaxPart(subj,"o")&&nw<=getMaxPart(subj,"w"),mm};
                    }
                    if (isAbsentMark(raw)) return {subj,raw:ABSENT,num:0,isGrade:false,valid:true,mm,absent:true};   // Ab counts as 0
                    const num = parseFloat(raw);
                    const valid = raw!==""&&!isNaN(num)&&num>=0&&num<=mm;
                    return {subj,raw,num,isGrade:false,valid,mm};
                  });
                  const markVals = subjVals.filter(v=>!v.isGrade&&v.valid) as {subj:string;raw:string;num:number;mm:number;valid:boolean;isGrade:false}[];
                  const total = markVals.reduce((t,v)=>t+v.num,0);
                  const totalMax = markVals.reduce((t,v)=>t+v.mm,0);
                  const pct = markVals.length>0?(total/totalMax)*100:null;
                  const overallGrade = pct!==null?getNumericGrade(pct):null;

                  return (
                    <tr key={s.id} className="hover:bg-cyan-50/20 transition-colors group">
                      <td className="px-2 py-1.5 sticky left-0 bg-white group-hover:bg-cyan-50 border-r border-gray-100 z-20 w-[150px] min-w-[150px] max-w-[150px] overflow-hidden shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]">
                        <div className="flex items-center gap-1.5">
                          <span className="text-gray-400 text-[10px] flex-shrink-0">{si+1}</span>
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-800 truncate">{s.name}</p>
                            <p className="font-mono text-gray-400 text-[10px] truncate">{s.rollNo}</p>
                          </div>
                        </div>
                      </td>
                      {subjVals.map(({subj,raw,valid,isGrade:ig},sji)=>(
                        <td key={subj} className="px-1 py-1.5 text-center border-l border-gray-100 align-top">
                          {ig ? (
                            <select value={raw} onChange={e=>setCell(s.id,subj,e.target.value)}
                              className={`w-[72px] px-1 py-1 border-2 rounded text-center text-xs font-bold focus:outline-none transition-colors ${raw===""?"border-gray-200 bg-gray-50 text-gray-400":"border-purple-300 bg-purple-50 text-purple-800"}`}>
                              <option value="">—</option>
                              {SUBJECT_GRADES.map(g=><option key={g} value={g}>{g}</option>)}
                              <option value={ABSENT}>Ab (absent)</option>
                            </select>
                          ) : isOral(subj) ? (
                            <>
                              <div className="flex items-center justify-center gap-1">
                                {(["o","w"] as const).map(part=>(
                                  <input key={part}
                                    id={part==="o"?`em-${s.id}-${sji}`:`em-${s.id}-${sji}-w`}
                                    type="text" inputMode="decimal" autoComplete="off" maxLength={6}
                                    onFocus={e=>e.target.select()}
                                    aria-label={`${subj} ${part==="o"?"oral":"written"} marks for ${s.name}`}
                                    value={partVal(s.id,subj,part)}
                                    onChange={e=>setPart(s.id,subj,part,e.target.value)}
                                    onKeyDown={e=>{
                                      if(e.key==="Enter"||e.key==="Tab"){e.preventDefault();
                                        const next = part==="o" ? document.getElementById(`em-${s.id}-${sji}-w`) : document.getElementById(`em-${s.id}-${sji+1}`);
                                        if(next)next.focus();else{const ns=classStudents[si+1];if(ns)document.getElementById(`em-${ns.id}-0`)?.focus();}}
                                      if(e.key==="ArrowDown"){e.preventDefault();const ns=classStudents[si+1];if(ns)document.getElementById(part==="o"?`em-${ns.id}-${sji}`:`em-${ns.id}-${sji}-w`)?.focus();}
                                      if(e.key==="ArrowUp"){e.preventDefault();const ps=classStudents[si-1];if(ps)document.getElementById(part==="o"?`em-${ps.id}-${sji}`:`em-${ps.id}-${sji}-w`)?.focus();}
                                    }}
                                    placeholder={part==="o"?"Oral":"Writ."}
                                    className={`w-[58px] px-1 py-1 border-2 rounded text-center focus:outline-none font-semibold transition-colors ${
                                      partVal(s.id,subj,part)===""?"border-gray-200 bg-gray-50 text-gray-400":"border-emerald-300 bg-emerald-50 text-emerald-800 focus:border-emerald-500"}`} />
                                ))}
                                <span className="w-9 text-center font-black text-gray-700">{raw===""?"—":raw}</span>
                              </div>
                              {raw !== "" && !isAbsentMark(raw) && (()=>{
                                const mm2 = (subjVals[sji] as any).mm ?? 100;
                                const g2 = subjectGradeForMarks(parseFloat(raw), mm2);   // 25-mark papers: the FA scale; others: by percentage
                                return <div className={`mt-0.5 text-[9px] px-1 py-0.5 rounded-full font-black inline-block ${GRADE_COLORS[g2] ?? ""}`}>{g2}</div>;
                              })()}
                            </>
                          ) : (
                            <>
                              <input
                                id={`em-${s.id}-${sji}`}
                                type="text" inputMode="decimal" autoComplete="off" maxLength={6}
                                onFocus={e=>e.target.select()}
                                aria-label={`${subj} marks for ${s.name}`}
                                value={raw}
                                onChange={e => setCell(s.id, subj, e.target.value)}
                                onKeyDown={e=>{
                                  if(e.key==="Enter"||e.key==="Tab"){e.preventDefault();const next=document.getElementById(`em-${s.id}-${sji+1}`);if(next)next.focus();else{const ns=classStudents[si+1];if(ns)document.getElementById(`em-${ns.id}-0`)?.focus();}}
                                  if(e.key==="ArrowDown"){e.preventDefault();const ns=classStudents[si+1];if(ns)document.getElementById(`em-${ns.id}-${sji}`)?.focus();}
                                  if(e.key==="ArrowUp"){e.preventDefault();const ps=classStudents[si-1];if(ps)document.getElementById(`em-${ps.id}-${sji}`)?.focus();}
                                }}
                                placeholder="—"
                                className={`w-[68px] px-1 py-1 border-2 rounded text-center focus:outline-none font-semibold transition-colors ${
                                  raw===""
                                    ? "border-gray-200 bg-gray-50 text-gray-400"
                                    : "border-cyan-300 bg-cyan-50 text-cyan-800 focus:border-cyan-500"
                                }`}
                              />
                              {raw !== "" && !isAbsentMark(raw) && (()=>{
                                const mm2 = (subjVals[sji] as any).mm ?? 100;
                                const g2 = subjectGradeForMarks(parseFloat(raw), mm2);   // 25-mark papers: the FA scale; others: by percentage
                                return <div className={`mt-0.5 text-[9px] px-1 py-0.5 rounded-full font-black inline-block ${GRADE_COLORS[g2] ?? ""}`}>{g2}</div>;
                              })()}
                            </>
                          )}
                        </td>
                      ))}
                      <td className="px-2 py-1.5 text-center border-l-2 border-cyan-200 font-black text-cyan-700 whitespace-nowrap">{markVals.length>0?`${total}/${totalMax}`:"—"}</td>
                      <td className="px-2 py-1.5 text-center border-l border-gray-100 font-semibold text-gray-600">{pct!==null?`${pct.toFixed(0)}%`:"—"}</td>
                      <td className="px-2 py-1.5 text-center border-l border-gray-100">{overallGrade?<span className={`px-1.5 py-0.5 rounded-full font-black ${NUMERIC_GRADE_COLOR[overallGrade]??""}`}>{overallGrade}</span>:<span className="text-gray-300">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-2.5 border-t border-gray-100 bg-gray-50 flex items-center gap-2 flex-wrap text-xs text-gray-500">
            <span className="font-semibold text-gray-600">Type <b>Ab</b> for a student who was absent (counted as 0). Clear a box and Save to remove a mark.</span>
            <span className="font-semibold text-gray-600">Grade (marks):</span>
            {["A+","A","B+","B","C+","C"].map(g=><span key={g} className={`px-2 py-0.5 rounded-full font-bold ${GRADE_COLORS[g]}`}>{g}</span>)}
            <span className="text-gray-400 ml-1">A+≥90% · A≥70% · B+≥50% · B≥30% · C&lt;30%</span>
            <span className="ml-3 px-2 py-0.5 rounded-full font-bold bg-purple-100 text-purple-700">Grade subject</span>
            <span className="text-gray-400">= teacher selects A+/A/B+/B/C directly</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── ResultsTab ────────────────────────────────────────────────────────────────
function ResultsTab({ restrictToClasses }: { restrictToClasses?: string[] } = {}) {
  const { students, examMarks, timetables, classList, academicYear, institutionName, academicScopeOf } = useSchoolData();
  const visibleClassList = useMemo(
    () => restrictToClasses ? classList.filter((c: ClassItem) => restrictToClasses.includes(c.id)) : classList,
    [classList, restrictToClasses]
  );
  const [selectedClass,   setSelectedClass]   = useState(restrictToClasses?.[0] ?? "1");
  const [selectedSection, setSelectedSection] = useState("A");
  const [selectedTtId,    setSelectedTtId]    = useState<number|null>(null);
  const [showCount,       setShowCount]       = useState<3|5|10|"all">("all");

  const classConfig   = classList.find((c: ClassItem) => c.id === selectedClass);
  const sections      = classConfig?.sections ?? ["A"];
  const classStudents = useMemo(()=>
    students.filter(s=>{const sc=academicScopeOf(s);return sc.classId===selectedClass&&sc.section===selectedSection;}),
    [students,selectedClass,selectedSection,academicScopeOf]
  );

  const completedTimetables = useMemo(()=>timetables.filter(t=>t.isCompleted),[timetables]);

  const relevantTimetables = useMemo(()=>completedTimetables.filter(tt=>{
    if (tt.scope==="school") return true;
    if (tt.scope==="class") {
      const [cls, sec] = (tt.classNum||"").split("-");
      if (cls !== selectedClass) return false;
      return !sec || sec === selectedSection;
    }
    return false;
  }), [completedTimetables, selectedClass, selectedSection]);

  const selectedTt  = completedTimetables.find(t=>t.id===selectedTtId) ?? null;
  const examType    = selectedTt?.examName ?? "";

  const studentsWithMarks = useMemo(()=>
    classStudents.map(student=>{
      const mark = examMarks.find(m=>
        m.studentId===student.id&&m.examType===examType&&
        m.classId===selectedClass&&m.section===selectedSection&&m.academicYear===academicYear
      );
      if (!mark) return null;
      const allSubs = (mark.subjects||mark.subjectMarks||[]) as SubjectMark[];
      const numSubs = allSubs.filter(s=>!s.isGradeSubject);
      const total   = numSubs.reduce((acc,s)=>acc+s.obtainedMarks,0);
      const max     = numSubs.reduce((acc,s)=>acc+s.maxMarks,0);
      const pct     = max>0?(total/max)*100:0;
      return {student,total,max,pct,grade:getNumericGrade(pct),subjects:allSubs};
    }).filter((x): x is NonNullable<typeof x> => x!==null).sort((a,b)=>b.pct-a.pct),
    [classStudents,examMarks,selectedClass,selectedSection,examType,academicYear]
  );

  const displayStudents = showCount==="all" ? studentsWithMarks : studentsWithMarks.slice(0, showCount);

  const dlCount = showCount==="all" ? studentsWithMarks.length : Math.min(showCount, studentsWithMarks.length);

  const downloadPDF = async () => {
    if (!selectedTt || studentsWithMarks.length===0) return;
    const { jsPDF } = await import("jspdf");
    const doc  = new jsPDF({ orientation:"portrait", unit:"mm", format:"a4" });
    const PW   = 210;
    const mg   = 15;
    const cW   = PW - mg*2;
    const rows = showCount==="all" ? studentsWithMarks : studentsWithMarks.slice(0, showCount);

    rows.forEach((entry, idx)=>{
      if (idx>0) doc.addPage();
      let y = mg;

      // ── Header band ──────────────────────────────────────────────────────
      doc.setFillColor(15,30,61);
      doc.rect(mg, y, cW, 20, "F");
      doc.setFont("helvetica","bold");
      doc.setFontSize(13);
      doc.setTextColor(255,255,255);
      doc.text(institutionName || "School", PW/2, y+8, {align:"center"});
      doc.setFontSize(8.5);
      doc.setFont("helvetica","normal");
      doc.text("Student Progress Report", PW/2, y+14.5, {align:"center"});
      y += 24;

      // ── Student info band ─────────────────────────────────────────────────
      doc.setFillColor(238,244,255);
      doc.rect(mg, y, cW, 26, "F");
      doc.setDrawColor(180,200,240);
      doc.setLineWidth(0.3);
      doc.rect(mg, y, cW, 26);
      doc.setFont("helvetica","bold");
      doc.setFontSize(11);
      doc.setTextColor(15,30,61);
      doc.text(entry.student.name, mg+4, y+8);
      doc.setFont("helvetica","normal");
      doc.setFontSize(8.5);
      doc.setTextColor(55,55,80);
      doc.text(
        `Class ${classConfig?.name ?? selectedClass}  ·  Section ${selectedSection}  ·  Roll No: ${entry.student.rollNo||"—"}`,
        mg+4, y+15
      );
      doc.text(`Exam: ${selectedTt.examName}  ·  Academic Year: ${academicYear}`, mg+4, y+22);
      const rank = studentsWithMarks.indexOf(entry)+1;
      doc.setFont("helvetica","bold");
      doc.setFontSize(20);
      doc.setTextColor(180,130,0);
      doc.text(`#${rank}`, PW-mg-5, y+14, {align:"right"});
      doc.setFontSize(7);
      doc.setFont("helvetica","normal");
      doc.setTextColor(140,100,0);
      doc.text("RANK", PW-mg-5, y+21, {align:"right"});
      y += 30;

      // ── Subject table ─────────────────────────────────────────────────────
      const RH   = 7.5;
      const cols = [
        {label:"Subject",   x:mg,       w:66},
        {label:"Max Marks", x:mg+66,    w:28},
        {label:"Obtained",  x:mg+94,    w:28},
        {label:"Grade",     x:mg+122,   w:24},
        {label:"Percent",   x:mg+146,   w:cW-146},
      ];
      doc.setFillColor(25,50,100);
      doc.rect(mg, y, cW, RH, "F");
      doc.setFont("helvetica","bold");
      doc.setFontSize(8);
      doc.setTextColor(255,255,255);
      cols.forEach(c=>doc.text(c.label, c.x+2, y+5.2));
      y += RH;

      doc.setTextColor(0,0,0);
      entry.subjects.forEach((sub, si)=>{
        if (y+RH>272) { doc.addPage(); y=mg; }
        if (si%2===0) { doc.setFillColor(248,250,255); doc.rect(mg,y,cW,RH,"F"); }
        doc.setFont("helvetica","normal");
        doc.setFontSize(8.5);
        if (sub.isGradeSubject) {
          doc.setTextColor(0,0,0);
          doc.text(sub.subject, cols[0].x+2, y+5);
          doc.setTextColor(120,90,180);
          doc.text("Grade Subject", cols[1].x+2, y+5);
          doc.setTextColor(0,0,0);
          doc.text("—", cols[2].x+2, y+5);
          doc.setFont("helvetica","bold");
          doc.setTextColor(100,50,180);
          doc.text(sub.grade||"—", cols[3].x+2, y+5);
          doc.setFont("helvetica","normal");
          doc.setTextColor(0,0,0);
          doc.text("—", cols[4].x+2, y+5);
        } else {
          const p2 = sub.maxMarks>0?(sub.obtainedMarks/sub.maxMarks)*100:0;
          doc.setTextColor(0,0,0);
          doc.text(sub.subject, cols[0].x+2, y+5);
          doc.text(String(sub.maxMarks), cols[1].x+2, y+5);
          doc.setFont("helvetica","bold");
          doc.text(sub.absent ? "Ab" : String(sub.obtainedMarks), cols[2].x+2, y+5);   // absent: Ab, counted as 0
          doc.setFont("helvetica","normal");
          doc.text(sub.absent ? "-" : subjectGradeForMarks(sub.obtainedMarks, sub.maxMarks), cols[3].x+2, y+5);
          doc.text(`${p2.toFixed(0)}%`, cols[4].x+2, y+5);
        }
        y += RH;
      });

      // ── Summary band ──────────────────────────────────────────────────────
      y += 4;
      if (y+22>285) { doc.addPage(); y=mg; }
      doc.setFillColor(215,250,230);
      doc.rect(mg, y, cW, 22, "F");
      doc.setDrawColor(80,190,120);
      doc.setLineWidth(0.4);
      doc.rect(mg, y, cW, 22);
      doc.setFont("helvetica","bold");
      doc.setFontSize(10);
      doc.setTextColor(20,100,50);
      doc.text(`Total: ${entry.total}/${entry.max}`, mg+5, y+9);
      doc.text(`Percentage: ${entry.pct.toFixed(1)}%`, mg+58, y+9);
      doc.text(`Grade: ${entry.grade}`, mg+122, y+9);
      doc.setFont("helvetica","normal");
      doc.setFontSize(8);
      doc.setTextColor(70,110,70);
      doc.text(
        `Rank #${rank} of ${studentsWithMarks.length}  ·  ${classConfig?.name||`Class ${selectedClass}`} / Section ${selectedSection}`,
        mg+5, y+17
      );
    });

    const dlLabel = showCount==="all" ? "all" : `top${showCount}`;
    doc.save(
      `results_${(classConfig?.name||`Class${selectedClass}`).replace(/\s+/g,"")}_Sec${selectedSection}_${selectedTt.examName.replace(/\s+/g,"_")}_${dlLabel}.pdf`
    );
  };

  return (
    <div className="space-y-3">

      {/* ── Filters + controls ── */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">Class</label>
            <select value={selectedClass} onChange={e=>{
              setSelectedClass(e.target.value);
              setSelectedSection(classList.find((c: ClassItem)=>c.id===e.target.value)?.sections[0]??"A");
              setSelectedTtId(null);
            }} className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white">
              {visibleClassList.map((c: ClassItem)=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-400 mb-1">Section</label>
            <select value={selectedSection} onChange={e=>{setSelectedSection(e.target.value);setSelectedTtId(null);}}
              className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white">
              {sections.map(s=><option key={s} value={s}>Section {s}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-gray-400 mb-1">Exam</label>
            <select value={selectedTtId??""} onChange={e=>setSelectedTtId(e.target.value?Number(e.target.value):null)}
              className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white">
              <option value="">— Select completed exam —</option>
              {relevantTimetables.map(tt=>(
                <option key={tt.id} value={tt.id}>{tt.examName} — {fmtDate(tt.startDate)}</option>
              ))}
            </select>
          </div>
        </div>

        {studentsWithMarks.length>0 && (
          <div className="flex items-center gap-1.5 flex-wrap mt-2.5 pt-2.5 border-t border-gray-100">
            <span className="text-xs text-gray-400 mr-0.5">Show / Download:</span>
            {([3,5,10,"all"] as const).map(v=>(
              <button key={String(v)} onClick={()=>setShowCount(v)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${showCount===v?"bg-amber-500 text-white":"bg-gray-100 text-gray-500 hover:bg-gray-200"}`}>
                {v==="all" ? `All (${studentsWithMarks.length})` : `Top ${v}`}
              </button>
            ))}
            <button onClick={downloadPDF}
              className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold transition-colors">
              <Download className="w-3.5 h-3.5" />
              Download PDF
              <span className="text-amber-100 font-normal">· {dlCount}p</span>
            </button>
          </div>
        )}
      </div>

      {/* ── Empty states ── */}
      {!selectedTt && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-10">
          <Trophy className="w-8 h-8 text-gray-200 mb-2" />
          <p className="text-gray-400 text-sm">Select a completed exam to view results</p>
        </div>
      )}
      {selectedTt && studentsWithMarks.length===0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-10">
          <BookOpen className="w-8 h-8 text-gray-200 mb-2" />
          <p className="text-gray-400 text-sm">No marks entered for {selectedTt.examName}</p>
        </div>
      )}

      {studentsWithMarks.length>0 && <>

        {/* ── Compact stats bar ── */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-2.5 flex items-center gap-5 flex-wrap">
          {[
            {label:"Students",   val:String(classStudents.length),         color:"text-blue-600"},
            {label:"Entered",    val:String(studentsWithMarks.length),      color:"text-indigo-600"},
            {label:"Avg",        val:`${(studentsWithMarks.reduce((s,m)=>s+m.pct,0)/studentsWithMarks.length).toFixed(1)}%`, color:"text-emerald-600"},
            {label:"Highest",    val:`${studentsWithMarks[0].pct.toFixed(1)}%`, color:"text-amber-600"},
          ].map((item,i)=>(
            <div key={item.label} className="flex items-center gap-1.5">
              {i>0 && <span className="text-gray-200 text-sm">|</span>}
              <span className="text-xs text-gray-400">{item.label}</span>
              <span className={`text-sm font-black ${item.color}`}>{item.val}</span>
            </div>
          ))}
          <span className="ml-auto text-xs text-gray-400">{classConfig?.name} / Sec {selectedSection} · {selectedTt?.examName}</span>
        </div>

        {/* ── Rankings table (compact, single view) ── */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
          <div className="px-4 py-2 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
            <Trophy className="w-3.5 h-3.5 text-yellow-500" />
            <span className="text-xs font-bold text-gray-600">
              {showCount==="all" || showCount>=studentsWithMarks.length ? "All Students" : `Top ${Math.min(showCount as number, studentsWithMarks.length)} Students`}
            </span>
            <span className="text-xs text-gray-300 ml-auto">{displayStudents.length} of {studentsWithMarks.length}</span>
          </div>
          <table className="w-full text-sm min-w-[520px]">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="pl-3 pr-1 py-2 text-left w-10"><span className="text-xs font-semibold text-gray-400 uppercase">#</span></th>
                <th className="px-2 py-2 text-left text-xs font-semibold text-gray-400 uppercase">Name</th>
                <th className="px-2 py-2 text-left text-xs font-semibold text-gray-400 uppercase hidden sm:table-cell whitespace-nowrap">Roll</th>
                <th className="px-2 py-2 text-right text-xs font-semibold text-gray-400 uppercase whitespace-nowrap">Total</th>
                <th className="px-2 py-2 text-right text-xs font-semibold text-gray-400 uppercase">%</th>
                <th className="px-3 py-2 text-right text-xs font-semibold text-gray-400 uppercase whitespace-nowrap">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {displayStudents.map((entry,i)=>{
                const isTop3 = i<3;
                const rankColor = i===0?"text-yellow-600 bg-yellow-50 border-yellow-200":i===1?"text-gray-500 bg-gray-50 border-gray-200":i===2?"text-amber-600 bg-amber-50 border-amber-200":"text-gray-400 bg-white border-gray-100";
                return (
                  <tr key={entry.student.id} className={`transition-colors hover:bg-gray-50 ${isTop3?"bg-amber-50/10":""}`}>
                    <td className="pl-3 pr-1 py-2">
                      <span className={`w-6 h-6 inline-flex items-center justify-center rounded-full text-xs font-black border ${rankColor}`}>
                        {i===0 ? "🥇" : i===1 ? "🥈" : i===2 ? "🥉" : i+1}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <p className="font-semibold text-gray-800 text-sm leading-tight">{entry.student.name}</p>
                      <p className="text-xs text-gray-400 sm:hidden">{entry.student.rollNo||"—"}</p>
                    </td>
                    <td className="px-2 py-2 font-mono text-xs text-gray-400 hidden sm:table-cell">{entry.student.rollNo||"—"}</td>
                    <td className="px-2 py-2 text-right text-xs font-semibold text-gray-600">{entry.total}/{entry.max}</td>
                    <td className="px-2 py-2 text-right font-bold text-gray-800">{entry.pct.toFixed(1)}%</td>
                    <td className="px-3 py-2 text-right">
                      <span className={`px-2 py-0.5 rounded-full font-black text-xs ${NUMERIC_GRADE_COLOR[entry.grade]||"bg-gray-100 text-gray-500"}`}>
                        {entry.grade}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

      </>}
    </div>
  );
}

// ── Manage Exams Tab ──────────────────────────────────────────────────────────
function ManageExamsTab() {
  const { examTypesList, timetables, addExam, renameExam, deleteExam } = useSchoolData();
  const confirm = useConfirm();

  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState("");
  const [adding, setAdding] = useState(false);

  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [rowError, setRowError] = useState<{ name: string; msg: string } | null>(null);

  const usageCount = (name: string) => timetables.filter(t => t.examName === name).length;

  const handleAdd = async () => {
    const name = newName.trim();
    setAddError("");
    if (!name) { setAddError("Enter an exam name."); return; }
    setAdding(true);
    try {
      await addExam(name);
      setNewName("");
    } catch (e: any) {
      setAddError(e.message || "Could not add exam.");
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (name: string) => { setRowError(null); setEditing(name); setEditValue(name); };
  const cancelEdit = () => { setEditing(null); setEditValue(""); };

  const saveEdit = async (oldName: string) => {
    const name = editValue.trim();
    setRowError(null);
    if (!name) { setRowError({ name: oldName, msg: "Name cannot be empty." }); return; }
    if (name === oldName) { cancelEdit(); return; }
    try {
      await renameExam(oldName, name);
      cancelEdit();
    } catch (e: any) {
      setRowError({ name: oldName, msg: e.message || "Could not rename exam." });
    }
  };

  const handleDelete = async (name: string) => {
    setRowError(null);
    if (!(await confirm(`Delete exam "${name}"?`, { danger: true, confirmLabel: "Delete" }))) return;
    try {
      await deleteExam(name);
    } catch (e: any) {
      setRowError({ name, msg: e.message || "Could not delete exam." });
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <h3 className="text-sm font-bold text-gray-800 mb-1 flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-emerald-600" /> Manage Exams
        </h3>
        <p className="text-xs text-gray-500 mb-4">
          Add, rename or remove exams. An exam that a timetable already uses cannot be edited or deleted.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={newName}
            onChange={e => { setNewName(e.target.value); setAddError(""); }}
            onKeyDown={e => { if (e.key === "Enter") handleAdd(); }}
            placeholder="New exam name (e.g. FA-5)"
            className="flex-1 px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-emerald-400" />
          <button onClick={handleAdd} disabled={adding}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60">
            <Plus className="w-4 h-4" /> Add Exam
          </button>
        </div>
        {addError && <p className="mt-2 text-xs text-red-600 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" /> {addError}</p>}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wide">
          All Exams ({examTypesList.length})
        </div>
        {examTypesList.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-400">No exams configured yet. Add one above.</div>
        ) : (
          <ul className="divide-y divide-gray-50">
            {examTypesList.map(name => {
              const count = usageCount(name);
              const inUse = count > 0;
              const isDefault = DEFAULT_EXAM_TYPES.includes(name);
              const locked = inUse || isDefault;
              const isEditing = editing === name;
              return (
                <li key={name} className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    {isEditing ? (
                      <>
                        <input
                          value={editValue}
                          autoFocus
                          onChange={e => setEditValue(e.target.value)}
                          onKeyDown={e => { if (e.key === "Enter") saveEdit(name); if (e.key === "Escape") cancelEdit(); }}
                          className="flex-1 px-3 py-2 border-2 border-emerald-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400" />
                        <button onClick={() => saveEdit(name)} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"><Check className="w-4 h-4" /></button>
                        <button onClick={cancelEdit} className="p-1.5 text-gray-400 hover:bg-gray-50 rounded-lg"><X className="w-4 h-4" /></button>
                      </>
                    ) : (
                      <>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${EXAM_TYPE_COLORS[name] ?? "bg-gray-100 text-gray-600 border-gray-200"}`}>{name}</span>
                        {isDefault && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                            <Lock className="w-3 h-3" /> Default
                          </span>
                        )}
                        {inUse && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                            <Lock className="w-3 h-3" /> In use · {count} timetable{count > 1 ? "s" : ""}
                          </span>
                        )}
                        <div className="ml-auto flex items-center gap-1">
                          <button onClick={() => startEdit(name)} disabled={locked}
                            title={isDefault ? "Cannot edit — default exam type" : inUse ? "Cannot edit — used by a timetable" : "Rename"}
                            className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-400">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDelete(name)} disabled={locked}
                            title={isDefault ? "Cannot delete — default exam type" : inUse ? "Cannot delete — used by a timetable" : "Delete"}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-gray-400">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  {rowError?.name === name && <p className="mt-2 text-xs text-red-600 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" /> {rowError.msg}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
type ExamTab = "manage"|"timetable"|"marks"|"results"|"hallticket"|"reportcard"|"grades";
const EXAM_TABS: {id:ExamTab;label:string;icon:React.ElementType;color:string}[] = [
  {id:"manage",     label:"Manage Exams", icon:Settings2,    color:"text-emerald-600"},
  {id:"timetable",  label:"Timetables",   icon:CalendarDays, color:"text-cyan-600"},
  {id:"marks",      label:"Marks Entry",  icon:BookOpen,     color:"text-indigo-600"},
  {id:"results",    label:"Results",      icon:Trophy,       color:"text-amber-600"},
  {id:"hallticket", label:"Hall Tickets", icon:Ticket,       color:"text-rose-600"},
  {id:"reportcard",  label:"Report Cards", icon:FileText,     color:"text-violet-600"},
  {id:"grades",      label:"Grades",       icon:FileText,     color:"text-violet-600"},   // teachers: only the five yearly grades
];

export function ExamManagement({ restrictToClasses, actingAsTeacherId, readOnlyTabs = false, hiddenTabs }: { restrictToClasses?: string[]; actingAsTeacherId?: number; readOnlyTabs?: boolean; hiddenTabs?: ExamTab[] } = {}) {
  // "Manage Exams" is a super-admin-only, global config tab — hide it in the teacher portal (readOnlyTabs).
  const visibleTabs = EXAM_TABS.filter(t =>
    !(hiddenTabs && hiddenTabs.includes(t.id)) &&
    !(readOnlyTabs && t.id === "manage") &&
    !(!readOnlyTabs && t.id === "grades")
  );
  const [activeTab, setActiveTab] = useState<ExamTab>(visibleTabs[0]?.id ?? "timetable");
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-1.5 flex gap-1 overflow-x-auto">
        {visibleTabs.map(t=>{const Icon=t.icon;const active=activeTab===t.id;return(
          <button key={t.id} onClick={()=>setActiveTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${active?"bg-[#0f1e3d] text-white shadow-sm":"text-gray-500 hover:bg-gray-50 hover:text-gray-800"}`}>
            <Icon className={`w-4 h-4 ${active?"text-white":t.color}`} />{t.label}
          </button>
        );})}
      </div>
      {activeTab==="manage"     && <ManageExamsTab />}
      {activeTab==="timetable"  && <TimetableTab restrictToClasses={restrictToClasses} readOnlyTabs={readOnlyTabs} />}
      {activeTab==="marks"      && <MarksTab restrictToClasses={restrictToClasses} actingAsTeacherId={actingAsTeacherId} />}
      {activeTab==="results"    && <ResultsTab restrictToClasses={restrictToClasses} />}
      {activeTab==="hallticket" && <HallTicketTab restrictToClasses={restrictToClasses} />}
      {activeTab==="reportcard" && <ReportCardTab restrictToClasses={restrictToClasses} actingAsTeacherId={actingAsTeacherId} />}
      {activeTab==="grades"     && <ReportCardTab restrictToClasses={restrictToClasses} actingAsTeacherId={actingAsTeacherId} entryOnly />}
    </div>
  );
}
