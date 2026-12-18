"use client";
import { formatTime12 } from "@/lib/time12";
import { useState, useMemo } from "react";
import { FileDown, Ticket, AlertCircle, Users, BookOpen, Eye, X } from "lucide-react";
import { useSchoolData, DEFAULT_SUBJECTS_BY_CLASS, ClassItem } from "@/context/SuperAdminDataContext";
import { generateHallTicketPDF, renderHallTicketPreview, type HallTicketStudent } from "@/lib/hallTicketPdf";

function fmtDisplayDate(d: string) {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" });
}
function fmtDisplayTime(t: string) {
  return formatTime12(t) || "—";
}


// ── HallTicketTab component ───────────────────────────────────────────────────
export function HallTicketTab({ restrictToClasses }: { restrictToClasses?: string[] } = {}) {
  const { students, timetables, subjectsByClass, classList, academicScopeOf, academicYear } = useSchoolData();
  const visibleClassList = useMemo(
    () => restrictToClasses ? classList.filter((c: ClassItem) => restrictToClasses.includes(c.id)) : classList,
    [classList, restrictToClasses]
  );
  const [selClass,   setSelClass]   = useState(restrictToClasses?.[0] ?? "1");
  const [selSection, setSelSection] = useState("A");
  const [selTtId,    setSelTtId]    = useState<number|null>(null);
  const [loading,    setLoading]    = useState(false);

  const classConfig = classList.find((c: ClassItem) => c.id === selClass);
  const sections    = classConfig?.sections ?? ["A"];

  // All timetables that cover the selected class (hall tickets issued before exam, so no isCompleted filter)
  const relevantTimetables = useMemo(() => timetables.filter(tt => {
    if (tt.scope === "school") return true;
    if (tt.scope === "class") {
      // classNum stored as "1-A", "6-B", etc.
      const [cls] = (tt.classNum || "").split("-");
      return cls === selClass;
    }
    if (tt.scope === "range") {
      const RANGE_MAP: Record<string,string[]> = {
        "Class 1–2":    ["1","2"],
        "Class 3–4":    ["3","4"],
        "Class 5":      ["5"],
      };
      const matchedClasses = RANGE_MAP[tt.classNum || ""];
      if (matchedClasses) return matchedClasses.includes(selClass);
      // Partial match fallback (in case classNum was stored slightly differently)
      for (const [label, classes] of Object.entries(RANGE_MAP)) {
        if ((tt.classNum || "").includes(label)) return classes.includes(selClass);
      }
      return false;
    }
    return false;
  }), [timetables, selClass]);

  const selectedTt = useMemo(() => timetables.find(t => t.id === selTtId) || null, [timetables, selTtId]);

  const classStudents: HallTicketStudent[] = useMemo(() =>
    students
      .filter(s => { const sc = academicScopeOf(s); return sc.classId === selClass && sc.section === selSection; })
      .sort((a,b) => a.rollNo.localeCompare(b.rollNo, undefined, { numeric:true }))
      .map(s => ({ id: s.id, name: s.name, rollNo: s.rollNo, studentId: s.studentId, fatherName: s.fatherName, admissionNumber: s.admissionNumber })),
    [students, selClass, selSection, academicScopeOf]
  );

  const subjects = useMemo(() => {
    if (!selectedTt) return subjectsByClass[selClass] || [];
    return [...new Set(selectedTt.entries.map(e => e.subject).filter(Boolean))];
  }, [selectedTt, selClass, subjectsByClass]);

  const ticketParams = () => ({
    timetable: selectedTt!,
    className: classConfig?.name ?? `Class ${selClass}`,
    section:   selSection,
    academicYear,
  });
  const [preview, setPreview] = useState<{ student: HallTicketStudent; url: string | null } | null>(null);
  const openPreview = async (student: HallTicketStudent) => {
    if (!selectedTt) return;
    setPreview({ student, url: null });
    try {
      const url = await renderHallTicketPreview(student, { students: [student], ...ticketParams() });
      setPreview({ student, url });
    } catch { setPreview(null); }
  };
  const downloadOne = async (student: HallTicketStudent) => {
    if (!selectedTt) return;
    await generateHallTicketPDF({ students: [student], ...ticketParams() });
  };

  const handleDownload = async () => {
    if (!selectedTt || classStudents.length === 0) return;
    setLoading(true);
    try {
      await generateHallTicketPDF({
        students:  classStudents,
        timetable: selectedTt,
        className: classConfig?.name ?? `Class ${selClass}`,
        section:   selSection,
        academicYear,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Selector card */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
        <div className="flex items-center gap-2 mb-4">
          <Ticket className="w-5 h-5 text-cyan-600" />
          <h3 className="font-black text-gray-800">Hall Ticket Generator</h3>
          <span className="text-xs text-gray-400 ml-1">— select exam + class → download PDF</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">Class</label>
            <select value={selClass} onChange={e=>{setSelClass(e.target.value);setSelSection(classList.find((c: ClassItem)=>c.id===e.target.value)?.sections[0]??"A");setSelTtId(null);}}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
              {visibleClassList.map((c: ClassItem)=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">Section</label>
            <select value={selSection} onChange={e=>{setSelSection(e.target.value);setSelTtId(null);}}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
              {sections.map(s=><option key={s} value={s}>Section {s}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">Exam / Timetable</label>
            <select value={selTtId??""} onChange={e=>setSelTtId(e.target.value?Number(e.target.value):null)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white">
              <option value="">— Select exam —</option>
              {relevantTimetables.map(tt=>(
                <option key={tt.id} value={tt.id}>
                  {tt.examName}{tt.isCompleted ? " ✓" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {relevantTimetables.length === 0 && (
          <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            No timetables found for this class. Create a timetable in the Timetables tab first.
          </div>
        )}
      </div>

      {/* Preview + download */}
      {selectedTt && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {/* Info bar */}
          <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] px-5 py-3 flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="font-bold text-white text-sm">{selectedTt.examName}</p>
              <p className="text-cyan-300 text-xs mt-0.5">
                {classConfig?.name} / Section {selSection} · {fmtDisplayDate(selectedTt.startDate)} – {fmtDisplayDate(selectedTt.endDate)}
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-cyan-200 text-xs">
                <Users className="w-4 h-4" />{classStudents.length} students
              </div>
              <div className="flex items-center gap-2 text-cyan-200 text-xs">
                <BookOpen className="w-4 h-4" />{subjects.length} subjects
              </div>
              <button
                onClick={handleDownload}
                disabled={loading || classStudents.length === 0}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-lg ${
                  loading || classStudents.length === 0
                    ? "bg-gray-400 text-gray-200 cursor-not-allowed"
                    : "bg-amber-400 hover:bg-amber-300 text-[#0f1e3d]"
                }`}
              >
                {loading
                  ? <><span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />Generating…</>
                  : <><FileDown className="w-4 h-4" />Download PDF</>
                }
              </button>
            </div>
          </div>

          {/* Exam schedule preview */}
          <div className="p-5">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Exam Schedule (printed on each ticket)</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[560px]">
                <thead>
                  <tr className="bg-[#0f1e3d] text-white">
                    {["#","Subject","Date","Written","Oral"].map(h=>(
                      <th key={h} className="px-3 py-2 text-left text-xs font-semibold whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...selectedTt.entries].sort((a,b)=>a.date.localeCompare(b.date)).map((e,i)=>(
                    <tr key={i} className={i%2===0?"bg-white":"bg-gray-50"}>
                      <td className="px-3 py-2 text-gray-400 text-xs">{i+1}</td>
                      <td className="px-3 py-2 font-semibold text-gray-800">{e.subject}</td>
                      <td className="px-3 py-2 text-gray-600">{fmtDisplayDate(e.date)}</td>
                      <td className="px-3 py-2 text-gray-600">{fmtDisplayTime(e.startTime||"")} – {fmtDisplayTime(e.endTime||"")}</td>
                      <td className="px-3 py-2 text-gray-600">{e.oralStartTime && e.oralEndTime ? `${fmtDisplayTime(e.oralStartTime)} – ${fmtDisplayTime(e.oralEndTime)}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Student list preview */}
          {classStudents.length === 0 ? (
            <div className="px-5 pb-5">
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-center">
                <p className="text-rose-600 font-semibold text-sm">No students found for {classConfig?.name} / Section {selSection}</p>
                <p className="text-rose-400 text-xs mt-1">Add students to this class first</p>
              </div>
            </div>
          ) : (
            <div className="px-5 pb-5">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">
                Students — {classStudents.length} hall ticket{classStudents.length!==1?"s":""} will be generated
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1">
                {classStudents.map(s=>(
                  <div key={s.id} className="bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 text-xs">
                    <p className="font-semibold text-gray-800 truncate">{s.name}</p>
                    <p className="text-gray-400 font-mono">{s.rollNo}</p>
                    <div className="flex gap-3 mt-1.5">
                      <button onClick={()=>openPreview(s)} className="flex items-center gap-1 font-semibold text-cyan-700 hover:underline"><Eye className="w-3 h-3" />Preview</button>
                      <button onClick={()=>downloadOne(s)} className="flex items-center gap-1 font-semibold text-[#0f1e3d] hover:underline"><FileDown className="w-3 h-3" />PDF</button>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-gray-400">
                The class PDF will have <strong>{classStudents.length}</strong> page{classStudents.length!==1?"s":""} (1 admit card per page).
              </p>
            </div>
          )}
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={()=>setPreview(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-100">
              <p className="font-black text-gray-800 text-sm truncate">{preview.student.name} — Hall Ticket</p>
              <button onClick={()=>downloadOne(preview.student)} className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f1e3d] text-white hover:bg-[#1a2f5a]"><FileDown className="w-3.5 h-3.5" />Download PDF</button>
              <button onClick={()=>setPreview(null)} className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="overflow-auto p-4 bg-gray-50">
              {preview.url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={preview.url} alt="Hall ticket preview" className="w-full rounded-lg border border-gray-200 shadow-sm" />
                : <p className="text-center text-sm text-gray-400 py-16">Rendering…</p>}
            </div>
          </div>
        </div>
      )}

      {!selectedTt && relevantTimetables.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-16">
          <Ticket className="w-10 h-10 text-gray-200 mb-3" />
          <p className="text-gray-400 text-sm">Select an exam above to preview and download hall tickets</p>
        </div>
      )}
    </div>
  );
}
