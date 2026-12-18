"use client";
import { useState, useMemo } from "react";
import { RULES, schoolDate } from "@/config/school.config";
import {
  CalendarDays, Check, X, Users, CheckCircle,
  XCircle, Save, RotateCcw, Search, AlertCircle,
} from "lucide-react";
import { useSchoolData, ClassItem, Student } from "@/context/SuperAdminDataContext";
import PersonAvatar from "@/components/shared/PersonAvatar";

type AttendanceStatus = "Present" | "Absent";

export function AttendanceManagement({ restrictToClasses, actingAsTeacherId, readOnly = false }: { restrictToClasses?: string[]; actingAsTeacherId?: number; readOnly?: boolean } = {}) {
  const { students, attendanceRecords, saveAttendance, classList, academicScopeOf } = useSchoolData();
  // Navodaya-flagged 4th/5th students follow the Navodaya class for attendance too,
  // so scope by their academic class/section rather than their physical one.
  const clsOf = (s: Student) => academicScopeOf(s).classId;
  const secOf = (s: Student) => academicScopeOf(s).section;

  const restrictedClassList = restrictToClasses && restrictToClasses.length>0
    ? classList.filter((c: ClassItem) => restrictToClasses.includes(c.id))
    : classList;

  const today = schoolDate();

  // Mark tab state
  const [activeTab,       setActiveTab]       = useState<"mark"|"view">(readOnly ? "view" : "mark");
  const [selectedClass,   setSelectedClass]   = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [selectedDate,    setSelectedDate]    = useState(today);
  const [search,          setSearch]          = useState("");
  const [saving,          setSaving]          = useState(false);
  const [showConfirm,     setShowConfirm]     = useState(false);
  const [localAttendance, setLocalAttendance] = useState<Record<number, AttendanceStatus>>({});
  const [toast,           setToast]           = useState<{type:"success"|"error"; text:string}|null>(null);
  const [isEditing,       setIsEditing]       = useState(false);

  // View tab state
  const [viewClass,   setViewClass]   = useState(restrictToClasses?.[0] ?? "");
  const [viewSection, setViewSection] = useState("");
  const [viewStudent, setViewStudent] = useState<number|null>(null);

  const classConfig  = classList.find((c: ClassItem) => c.id === selectedClass);
  const sections     = classConfig?.sections ?? [];
  const isAllSec     = selectedSection === "all";

  // Students for the mark tab
  const classStudents = useMemo(() => {
    if (!selectedClass || !selectedSection) return [];
    return students
      .filter(s => {
        if (clsOf(s) !== selectedClass) return false;
        if (!isAllSec && secOf(s) !== selectedSection) return false;
        if (search && !(s.name ?? "").toLowerCase().includes(search.toLowerCase()) && !(s.rollNo ?? "").includes(search)) return false;
        return true;
      })
      .sort((a, b) => {
        if (isAllSec && secOf(a) !== secOf(b)) return (secOf(a) ?? "").localeCompare(secOf(b) ?? "");
        return (a.rollNo ?? "").localeCompare(b.rollNo ?? "", undefined, { numeric: true });
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, selectedClass, selectedSection, isAllSec, search, academicScopeOf]);

  // Existing record (single section only)
  const existingRecord = useMemo(() => {
    if (!selectedClass || !selectedSection || isAllSec) return null;
    return attendanceRecords.find(
      r => r.date === selectedDate && r.classId === selectedClass && r.section === selectedSection
    ) ?? null;
  }, [attendanceRecords, selectedDate, selectedClass, selectedSection, isAllSec]);

  const hasAnyExisting = isAllSec
    ? sections.some(sec => attendanceRecords.some(r => r.date === selectedDate && r.classId === selectedClass && r.section === sec))
    : !!existingRecord;

  const existingStatusForStudent = (studentId: number, section: string): AttendanceStatus | null => {
    const rec = attendanceRecords.find(r => r.date === selectedDate && r.classId === selectedClass && r.section === section);
    const entry = rec?.entries.find(e => e.studentId === studentId);
    return entry ? (entry.status as AttendanceStatus) : null;
  };

  const effectiveStatus = (studentId: number, section: string): AttendanceStatus => {
    if (localAttendance[studentId] !== undefined) return localAttendance[studentId];
    return existingStatusForStudent(studentId, section) ?? "Present";
  };

  const setStatus = (studentId: number, status: AttendanceStatus) =>
    setLocalAttendance(prev => ({ ...prev, [studentId]: status }));

  const markAll = (status: AttendanceStatus) => {
    const map: Record<number, AttendanceStatus> = {};
    classStudents.forEach(s => { map[s.id] = status; });
    setLocalAttendance(map);
  };

  const stats = useMemo(() => {
    const present = classStudents.filter(s => effectiveStatus(s.id, secOf(s)) === "Present").length;
    const absent  = classStudents.filter(s => effectiveStatus(s.id, secOf(s)) === "Absent").length;
    return { present, absent, total: classStudents.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classStudents, localAttendance, attendanceRecords, selectedDate, selectedClass]);

  const showToast = (type: "success"|"error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const handleSaveConfirm = async () => {
    setShowConfirm(false);
    setSaving(true);
    try {
      if (isAllSec) {
        const bySec: Record<string, typeof classStudents> = {};
        classStudents.forEach(s => { (bySec[secOf(s)] = bySec[secOf(s)] || []).push(s); });
        for (const sec of Object.keys(bySec)) {
          const entries = bySec[sec].map(s => ({ studentId: s.id, status: effectiveStatus(s.id, secOf(s)) }));
          await saveAttendance(selectedClass, sec, selectedDate, entries, actingAsTeacherId);
        }
      } else {
        const entries = classStudents.map(s => ({ studentId: s.id, status: effectiveStatus(s.id, secOf(s)) }));
        await saveAttendance(selectedClass, selectedSection, selectedDate, entries, actingAsTeacherId);
      }
      setLocalAttendance({});
      setIsEditing(false);
      showToast("success", `Attendance saved — ${stats.present} present, ${stats.absent} absent`);
    } catch (e: any) {
      showToast("error", e.message || "Failed to save attendance");
    } finally {
      setSaving(false);
    }
  };

  // View tab helpers
  const viewClassStudents = useMemo(() =>
    students.filter(s => clsOf(s) === viewClass && secOf(s) === viewSection)
      .sort((a, b) => (a.rollNo ?? "").localeCompare(b.rollNo ?? "", undefined, { numeric: true })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students, viewClass, viewSection, academicScopeOf]
  );

  const viewClassRecords = useMemo(() =>
    attendanceRecords.filter(r => r.classId === viewClass && r.section === viewSection)
      .sort((a, b) => b.date.localeCompare(a.date)),
    [attendanceRecords, viewClass, viewSection]
  );

  const studentSummary = (studentId: number) => {
    const total   = viewClassRecords.length;
    const present = viewClassRecords.filter(r => r.entries.find(e => e.studentId === studentId)?.status === "Present").length;
    const absent  = viewClassRecords.filter(r => r.entries.find(e => e.studentId === studentId)?.status === "Absent").length;
    const pct     = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, pct };
  };

  const viewClassConfig = classList.find((c: ClassItem) => c.id === viewClass);
  const viewSections    = viewClassConfig?.sections ?? [];

  return (
    <div className="space-y-3">

      {/* ── Toast ── */}
      {toast && (
        <div className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm font-semibold shadow-sm border ${toast.type==="success"?"bg-emerald-50 border-emerald-200 text-emerald-800":"bg-red-50 border-red-200 text-red-800"}`}>
          {toast.type==="success"
            ? <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0"/>
            : <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0"/>}
          <span className="flex-1">{toast.text}</span>
          <button onClick={()=>setToast(null)} className="text-gray-400 hover:text-gray-600"><X className="w-3.5 h-3.5"/></button>
        </div>
      )}

      {/* ── Tab switcher ── */}
      {!readOnly && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-1 flex gap-1">
          <button onClick={()=>setActiveTab("mark")}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${activeTab==="mark"?"bg-purple-600 text-white shadow-sm":"text-gray-500 hover:bg-gray-50"}`}>
            Mark Attendance
          </button>
          <button onClick={()=>setActiveTab("view")}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${activeTab==="view"?"bg-purple-600 text-white shadow-sm":"text-gray-500 hover:bg-gray-50"}`}>
            View Records
          </button>
        </div>
      )}

      {/* ── MARK TAB ── */}
      {activeTab==="mark" && !readOnly && <>

        {/* Filters */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Date</label>
              <input type="date" value={selectedDate} max={today}
                onChange={e=>{ setSelectedDate(e.target.value); setLocalAttendance({}); setIsEditing(false); }}
                className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Class</label>
              <select value={selectedClass}
                onChange={e=>{ setSelectedClass(e.target.value); setSelectedSection(""); setLocalAttendance({}); setIsEditing(false); }}
                className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                <option value="">Select class...</option>
                {restrictedClassList.map((c: ClassItem)=><option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Section</label>
              <select value={selectedSection}
                onChange={e=>{ setSelectedSection(e.target.value); setLocalAttendance({}); setIsEditing(false); }}
                disabled={!selectedClass}
                className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white disabled:bg-gray-50 disabled:text-gray-400">
                <option value="">Select section...</option>
                <option value="all">All Sections</option>
                {sections.map(s=><option key={s} value={s}>Section {s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Search</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input type="text" placeholder="Name or Roll No..."
                  value={search} onChange={e=>setSearch(e.target.value)}
                  disabled={!selectedSection}
                  className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:bg-gray-50 disabled:text-gray-400" />
              </div>
            </div>
          </div>
        </div>

        {/* Empty: no selection */}
        {(!selectedClass || !selectedSection) && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-10">
            <Users className="w-8 h-8 text-gray-200 mb-2" />
            <p className="text-gray-400 text-sm">Select a class and section to mark attendance</p>
          </div>
        )}

        {/* Empty: no students */}
        {selectedClass && selectedSection && classStudents.length===0 && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-10">
            <Users className="w-8 h-8 text-gray-200 mb-2" />
            <p className="text-gray-400 text-sm">No students found</p>
          </div>
        )}

        {selectedClass && selectedSection && classStudents.length>0 && (()=>{ const isLocked = hasAnyExisting && !isEditing; return (<>

          {/* Already-marked banner with Edit button */}
          {hasAnyExisting && (
            <div className={`border rounded-xl px-4 py-3 flex items-center gap-2.5 ${isLocked?"bg-amber-50 border-amber-200":"bg-blue-50 border-blue-200"}`}>
              <AlertCircle className={`w-4 h-4 flex-shrink-0 ${isLocked?"text-amber-500":"text-blue-500"}`}/>
              <div className="flex-1">
                <p className={`text-sm font-bold ${isLocked?"text-amber-800":"text-blue-800"}`}>
                  {isLocked ? "Attendance already marked" : "Editing attendance"}
                </p>
                <p className={`text-xs ${isLocked?"text-amber-600":"text-blue-600"}`}>
                  {isLocked ? "Attendance for this date is already saved." : "You are editing saved attendance. Save again to update."}
                </p>
              </div>
              {isLocked ? (
                <button onClick={()=>{ setIsEditing(true); setLocalAttendance({}); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold transition-colors flex-shrink-0">
                  Edit
                </button>
              ) : (
                <button onClick={()=>{ setIsEditing(false); setLocalAttendance({}); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg text-xs font-semibold transition-colors flex-shrink-0">
                  Cancel
                </button>
              )}
            </div>
          )}

          {/* Stats + mark-all bar (hidden when locked) */}
          {!isLocked && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-3 py-2 flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1">
              <CheckCircle className="w-3.5 h-3.5" /> Present: {stats.present}
            </span>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1">
              <XCircle className="w-3.5 h-3.5" /> Absent: {stats.absent}
            </span>
            <span className="text-xs text-gray-400">/ {stats.total}</span>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-xs text-gray-400">Mark all:</span>
              <button onClick={()=>markAll("Present")}
                className="px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 transition-colors">
                Present
              </button>
              <button onClick={()=>markAll("Absent")}
                className="px-2.5 py-1 text-xs font-semibold rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 transition-colors">
                Absent
              </button>
            </div>
          </div>
          )}

          {/* Student list */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-3 py-2 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <span className="text-xs font-bold text-gray-600">
                {classConfig?.name}{isAllSec ? " / All Sections" : ` / Sec ${selectedSection}`} · {selectedDate}
              </span>
              <span className="text-xs text-gray-400">{classStudents.length} students</span>
            </div>

            <div className="divide-y divide-gray-50">
              {classStudents.map(student=>{
                const isPresent = effectiveStatus(student.id, secOf(student)) === "Present";
                return (
                  <div key={student.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50/60 transition-colors">
                    {/* Avatar */}
                    <PersonAvatar personId={student.studentId} name={student.name} gender={student.gender} size="sm" />
                    {/* Name + roll */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 leading-snug truncate">{student.name}</p>
                      <p className="text-xs text-gray-400 leading-snug">
                        {student.rollNo}{isAllSec ? ` · Sec ${secOf(student)}` : ""}
                      </p>
                    </div>
                    {/* P / A buttons — locked if already saved and not editing */}
                    <div className="flex gap-1 flex-shrink-0">
                      {isLocked ? (
                        <span className={`px-2.5 py-1 rounded-lg text-xs font-black border-2 ${isPresent?"bg-emerald-100 border-emerald-200 text-emerald-700":"bg-red-100 border-red-200 text-red-700"}`}>
                          {isPresent ? "P" : "A"}
                        </span>
                      ) : (<>
                        <button onClick={()=>setStatus(student.id,"Present")}
                          className={`w-8 h-8 rounded-lg text-xs font-black border-2 transition-all ${isPresent?"bg-emerald-500 border-emerald-500 text-white shadow-sm":"bg-white border-gray-200 text-gray-400 hover:border-emerald-300 hover:text-emerald-600"}`}>
                          P
                        </button>
                        <button onClick={()=>setStatus(student.id,"Absent")}
                          className={`w-8 h-8 rounded-lg text-xs font-black border-2 transition-all ${!isPresent?"bg-red-500 border-red-500 text-white shadow-sm":"bg-white border-gray-200 text-gray-400 hover:border-red-300 hover:text-red-600"}`}>
                          A
                        </button>
                      </>)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="px-3 py-2.5 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs text-gray-500 font-semibold">
                {stats.present}/{stats.total} Present ({stats.total>0?Math.round((stats.present/stats.total)*100):0}%)
              </span>
              {!isLocked && <div className="flex gap-2">
                <button onClick={()=>setLocalAttendance({})}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-xs font-semibold transition-colors">
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
                <button onClick={()=>setShowConfirm(true)} disabled={saving}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-60">
                  <Save className="w-3.5 h-3.5" />
                  {saving ? "Saving…" : "Save Attendance"}
                </button>
              </div>}
            </div>
          </div>

        </>); })()}
      </>}

      {/* ── CONFIRMATION MODAL ── */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
            <div className="p-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center flex-shrink-0">
                  <Save className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <p className="font-black text-gray-800 text-sm">Confirm Save Attendance</p>
                  <p className="text-xs text-gray-400">
                    {classConfig?.name}{isAllSec?" / All Sections":` / Sec ${selectedSection}`} · {selectedDate}
                  </p>
                </div>
              </div>
              <div className="bg-gray-50 rounded-xl p-3 mb-4 flex items-center gap-3">
                <div className="flex-1 text-center">
                  <p className="text-2xl font-black text-emerald-600">{stats.present}</p>
                  <p className="text-xs text-gray-400 font-semibold">Present</p>
                </div>
                <div className="w-px h-8 bg-gray-200"/>
                <div className="flex-1 text-center">
                  <p className="text-2xl font-black text-red-500">{stats.absent}</p>
                  <p className="text-xs text-gray-400 font-semibold">Absent</p>
                </div>
                <div className="w-px h-8 bg-gray-200"/>
                <div className="flex-1 text-center">
                  <p className="text-2xl font-black text-gray-600">{stats.total}</p>
                  <p className="text-xs text-gray-400 font-semibold">Total</p>
                </div>
              </div>
              <p className="text-xs text-gray-400 text-center mb-4">
                Attendance will be saved to the database.
                {hasAnyExisting ? " Existing record will be updated." : ""}
              </p>
            </div>
            <div className="flex border-t border-gray-100">
              <button onClick={()=>setShowConfirm(false)}
                className="flex-1 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50 rounded-bl-2xl transition-colors">
                Cancel
              </button>
              <div className="w-px bg-gray-100"/>
              <button onClick={handleSaveConfirm}
                className="flex-1 py-3 text-sm font-semibold text-purple-600 hover:bg-purple-50 rounded-br-2xl transition-colors">
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW TAB ── */}
      {activeTab==="view" && <>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Class</label>
              <select value={viewClass}
                onChange={e=>{ setViewClass(e.target.value); setViewSection(""); setViewStudent(null); }}
                className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white">
                <option value="">Select class...</option>
                {restrictedClassList.map((c: ClassItem)=><option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Section</label>
              <select value={viewSection}
                onChange={e=>{ setViewSection(e.target.value); setViewStudent(null); }}
                disabled={!viewClass}
                className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white disabled:bg-gray-50 disabled:text-gray-400">
                <option value="">Select section...</option>
                {viewSections.map(s=><option key={s} value={s}>Section {s}</option>)}
              </select>
            </div>
            <div className="col-span-2 md:col-span-1">
              <label className="block text-xs font-semibold text-gray-400 mb-1">Student</label>
              <select value={viewStudent??""} onChange={e=>setViewStudent(e.target.value?Number(e.target.value):null)}
                disabled={!viewSection}
                className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white disabled:bg-gray-50 disabled:text-gray-400">
                <option value="">All Students</option>
                {viewClassStudents.map(s=><option key={s.id} value={s.id}>{s.rollNo}. {s.name}</option>)}
              </select>
            </div>
          </div>
        </div>

        {(!viewClass || !viewSection) && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-10">
            <CalendarDays className="w-8 h-8 text-gray-200 mb-2"/>
            <p className="text-gray-400 text-sm">Select class and section to view records</p>
          </div>
        )}

        {viewClass && viewSection && viewClassRecords.length===0 && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-10">
            <CalendarDays className="w-8 h-8 text-gray-200 mb-2"/>
            <p className="text-gray-400 text-sm">No attendance records found</p>
          </div>
        )}

        {viewClass && viewSection && viewClassRecords.length>0 && <>
          {viewStudent ? (()=>{
            const st = viewClassStudents.find(s=>s.id===viewStudent);
            if (!st) return null;
            const sum = studentSummary(viewStudent);
            return (
              <div className="space-y-3">
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <PersonAvatar personId={st.studentId} name={st.name} gender={st.gender} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-gray-800 text-sm truncate">{st.name}</p>
                      <p className="text-xs text-gray-400">Roll: {st.rollNo} · {viewClassConfig?.name} / Sec {viewSection}</p>
                    </div>
                    <button onClick={()=>setViewStudent(null)} className="p-1.5 text-gray-400 hover:bg-gray-100 rounded-lg flex-shrink-0">
                      <X className="w-4 h-4"/>
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      {l:"Days",    v:sum.total,   c:"text-blue-600",    b:"bg-blue-50"},
                      {l:"Present", v:sum.present, c:"text-emerald-600", b:"bg-emerald-50"},
                      {l:"Absent",  v:sum.absent,  c:"text-red-600",     b:"bg-red-50"},
                      {l:"Attd %",  v:`${sum.pct}%`, c:sum.pct>=RULES.attendanceMinPercent?"text-emerald-600":"text-red-600", b:sum.pct>=RULES.attendanceMinPercent?"bg-emerald-50":"bg-red-50"},
                    ].map(item=>(
                      <div key={item.l} className={`${item.b} rounded-lg p-2 text-center`}>
                        <p className="text-xs text-gray-400 mb-0.5">{item.l}</p>
                        <p className={`text-lg font-black ${item.c}`}>{item.v}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                  <div className="px-3 py-2 border-b border-gray-100 bg-gray-50">
                    <span className="text-xs font-bold text-gray-600">Day-by-Day Records</span>
                  </div>
                  <div className="divide-y divide-gray-50">
                    {viewClassRecords.map(r=>{
                      const entry = r.entries.find(e=>e.studentId===viewStudent);
                      const status = (entry?.status ?? "Present") as AttendanceStatus;
                      return (
                        <div key={r.date} className="flex items-center gap-3 px-3 py-2">
                          <CalendarDays className="w-3.5 h-3.5 text-gray-300 flex-shrink-0"/>
                          <span className="text-sm text-gray-700 flex-1">{r.date}</span>
                          <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${status==="Present"?"bg-emerald-100 text-emerald-700":"bg-red-100 text-red-700"}`}>
                            {status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })() : (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-3 py-2 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                <span className="text-xs font-bold text-gray-600">{viewClassConfig?.name} / Sec {viewSection} Summary</span>
                <span className="text-xs text-gray-400">{viewClassRecords.length} records</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[520px]">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50">
                      <th className="text-left px-3 py-2 text-xs font-semibold text-gray-400 whitespace-nowrap">Student</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-gray-400 whitespace-nowrap">Days</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-emerald-600 whitespace-nowrap">Present</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-red-600 whitespace-nowrap">Absent</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-gray-400 whitespace-nowrap">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewClassStudents.map(st=>{
                      const sum = studentSummary(st.id);
                      return (
                        <tr key={st.id} className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer" onClick={()=>setViewStudent(st.id)}>
                          <td className="px-3 py-2">
                            <p className="font-semibold text-gray-800 text-sm leading-snug">{st.name}</p>
                            <p className="text-xs text-gray-400">{st.rollNo}</p>
                          </td>
                          <td className="px-2 py-2 text-center text-sm font-semibold text-gray-600">{sum.total}</td>
                          <td className="px-2 py-2 text-center text-sm font-semibold text-emerald-600">{sum.present}</td>
                          <td className="px-2 py-2 text-center text-sm font-semibold text-red-600">{sum.absent}</td>
                          <td className="px-2 py-2 text-center">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${sum.pct>=RULES.attendanceMinPercent?"bg-emerald-100 text-emerald-700":"bg-red-100 text-red-700"}`}>
                              {sum.pct}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>}
      </>}

    </div>
  );
}
