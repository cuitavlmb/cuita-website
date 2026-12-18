"use client";
// Exams → "Report Cards": the yearly entry sheet for the five common grades, plus Preview / Download of the
// one-semester and annual report cards (one student, or a whole class in one PDF).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Eye, FileText, Loader2, Save, X } from "lucide-react";
import { useSchoolData, type ClassItem, type Student } from "@/context/SuperAdminDataContext";
import {
  buildReportCard, nextClassId, type CardKind, type ReportCardData, type ReportExtras,
} from "@/lib/reportCardData";

export const CARD_KIND_LABEL: Record<CardKind, string> = { sem1: "Semester 1", sem2: "Semester 2", annual: "Annual" };

// Builds a report card for any student from the data the app already holds.
export function useReportCardBuilder() {
  const { examMarks, subjectsByClass, gradeSubjectsByClass, classList, attendanceRecords, academicYear, academicScopeOf } = useSchoolData();
  const buildFor = useCallback((student: Student, kind: CardKind, extras?: ReportExtras): ReportCardData => {
    const scope = academicScopeOf(student);
    const nextId = student.hasNavodaya ? null : nextClassId(student.class);
    const nameOf = (id: string) => classList.find((c: ClassItem) => c.id === id)?.name ?? id;
    return buildReportCard({
      student, kind, academicYear,
      classId: scope.classId, section: scope.section,
      classLabel: nameOf(student.class),
      nextClassLabel: nextId ? nameOf(nextId) : "",
      subjects: subjectsByClass[scope.classId] || [],
      gradeSubjects: gradeSubjectsByClass[scope.classId] || [],
      examMarks, extras, attendanceRecords,
    });
  }, [examMarks, subjectsByClass, gradeSubjectsByClass, classList, attendanceRecords, academicYear, academicScopeOf]);
  return { buildFor, academicYear };
}

export async function fetchReportExtras(year: string, opts: { studentId?: number; classId?: string; teacherId?: number } = {}): Promise<Record<number, ReportExtras>> {
  const q = new URLSearchParams({ year });
  if (opts.studentId != null) q.set("student_id", String(opts.studentId));
  if (opts.classId) q.set("class", opts.classId);
  if (opts.teacherId != null) q.set("teacherId", String(opts.teacherId));
  const res = await fetch(`/api/super-admin/report-extras?${q}`);
  const data = await res.json();
  const map: Record<number, ReportExtras> = {};
  for (const r of data.extras ?? []) map[r.studentId] = r;
  return map;
}

const GRADE_OPTIONS = ["A+", "A", "B+", "B", "C+", "C"];
const EXTRA_FIELDS: { key: keyof ReportExtras; label: string }[] = [
  { key: "coCurricular",  label: "Co-curricular" },
  { key: "cultural",      label: "Cultural" },
  { key: "valuesMorals",  label: "Values & Morals" },
  { key: "communication", label: "Communication" },
  { key: "discipline",    label: "Discipline" },
];

type SheetRow = Record<string, string>;

export function ReportCardTab({ restrictToClasses, actingAsTeacherId, entryOnly = false }: { restrictToClasses?: string[]; actingAsTeacherId?: number; entryOnly?: boolean } = {}) {
  const { students, classList, academicScopeOf, currentUser } = useSchoolData();
  const { buildFor, academicYear } = useReportCardBuilder();

  const visibleClassList = useMemo(
    () => restrictToClasses ? classList.filter((c: ClassItem) => restrictToClasses.includes(c.id)) : classList,
    [classList, restrictToClasses],
  );
  const [selectedClass, setSelectedClass] = useState(restrictToClasses?.[0] ?? visibleClassList[0]?.id ?? "1");
  const [selectedSection, setSelectedSection] = useState("A");
  const sections = classList.find((c: ClassItem) => c.id === selectedClass)?.sections ?? ["A"];

  const classStudents = useMemo(() =>
    students.filter((s: Student) => { const sc = academicScopeOf(s); return sc.classId === selectedClass && sc.section === selectedSection; })
      .sort((a: Student, b: Student) => (a.rollNo ?? "").localeCompare(b.rollNo ?? "", undefined, { numeric: true })),
    [students, selectedClass, selectedSection, academicScopeOf]);

  const [sheet, setSheet] = useState<Record<number, SheetRow>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);

  // Load the saved grades whenever the class / section / year changes
  useEffect(() => {
    if (!academicYear) return;
    let cancelled = false;
    setLoading(true);
    fetchReportExtras(academicYear, { classId: selectedClass, teacherId: actingAsTeacherId })
      .then(map => {
        if (cancelled) return;
        const next: Record<number, SheetRow> = {};
        for (const s of classStudents) next[s.id] = { ...(map[s.id] as unknown as SheetRow ?? {}) };
        setSheet(next);
        setDirty(false);
      })
      .catch(() => { if (!cancelled) setMessage({ text: "Could not load saved grades", error: true }); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academicYear, selectedClass, selectedSection, actingAsTeacherId, students.length]);

  const setCell = (id: number, key: string, value: string) => {
    setSheet(prev => ({ ...prev, [id]: { ...(prev[id] ?? {}), [key]: value } }));
    setDirty(true);
    setMessage(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const rows = classStudents.map((s: Student) => ({ studentId: s.id, ...(sheet[s.id] ?? {}) }));
      const res = await fetch("/api/super-admin/report-extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academicYear, classId: selectedClass, teacherId: actingAsTeacherId, updatedBy: currentUser.name, rows }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setDirty(false);
      setMessage({ text: "Grades saved" });
    } catch (e: any) {
      setMessage({ text: e.message || "Save failed", error: true });
    } finally {
      setSaving(false);
    }
  };

  const extrasOf = (id: number): ReportExtras => (sheet[id] ?? {}) as ReportExtras;

  // Read-only results shown beside the entry boxes
  const summaries = useMemo(() => classStudents.map((s: Student) => {
    const c = buildFor(s, "annual", extrasOf(s.id));
    return {
      student: s,
      sem1: buildFor(s, "sem1", extrasOf(s.id)).semesters[0].summary[3].pct,
      sem2: c.semesters[0].summary[3].pct,
      attendance: c.attendance,
      pe: c.partB[5].grade,
      cursive: c.partB[6].grade,
      peFromMarks: !!c.peFromMarks,          // from Marks Entry: shown, not chosen here
      cursiveFromMarks: !!c.cursiveFromMarks,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [classStudents, buildFor, sheet]);

  // ── Preview ────────────────────────────────────────────────────────────────
  const [preview, setPreview] = useState<{ student: Student; kind: CardKind } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    if (!preview) { setPreviewUrl(null); return; }
    let cancelled = false;
    setPreviewBusy(true);
    (async () => {
      try {
        const { renderReportCardCanvas } = await import("@/lib/reportCardPdf");
        const canvas = await renderReportCardCanvas(buildFor(preview.student, preview.kind, extrasOf(preview.student.id)));
        if (!cancelled) setPreviewUrl(canvas.toDataURL("image/jpeg", 0.92));
      } catch {
        if (!cancelled) setMessage({ text: "Could not draw the report card", error: true });
      } finally {
        if (!cancelled) setPreviewBusy(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview]);

  const downloadOne = async (student: Student, kind: CardKind) => {
    setDownloading(`${student.id}-${kind}`);
    try {
      const { generateReportCardPDF } = await import("@/lib/reportCardPdf");
      await generateReportCardPDF(buildFor(student, kind, extrasOf(student.id)));
    } finally {
      setDownloading(null);
    }
  };

  const [classProgress, setClassProgress] = useState<{ kind: CardKind; done: number; total: number } | null>(null);
  const downloadClass = async (kind: CardKind) => {
    if (classStudents.length === 0 || classProgress) return;
    setClassProgress({ kind, done: 0, total: classStudents.length });
    try {
      const { generateClassReportCardsPDF } = await import("@/lib/reportCardPdf");
      const label = `${classList.find((c: ClassItem) => c.id === selectedClass)?.name ?? selectedClass}-${selectedSection}`;
      const cards = classStudents.map((s: Student) => buildFor(s, kind, extrasOf(s.id)));
      await generateClassReportCardsPDF(cards, label, (done, total) => setClassProgress({ kind, done, total }));
    } catch {
      setMessage({ text: "Could not create the class PDF", error: true });
    } finally {
      setClassProgress(null);
    }
  };

  const selectCls = "border border-gray-200 rounded-lg px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cyan-300";

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="w-5 h-5 text-cyan-600" />
          <h3 className="font-black text-gray-800">{entryOnly ? "Grades" : "Report Cards"}</h3>
          <span className="text-xs text-gray-400">— marks, attendance and subjects fill in automatically; enter the five common grades once for the year ({academicYear || "—"})</span>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-gray-500">Class
            <select className={`${selectCls} block mt-1`} value={selectedClass}
              onChange={e => { setSelectedClass(e.target.value); setSelectedSection(classList.find((c: ClassItem) => c.id === e.target.value)?.sections?.[0] ?? "A"); }}>
              {visibleClassList.map((c: ClassItem) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-500">Section
            <select className={`${selectCls} block mt-1`} value={selectedSection} onChange={e => setSelectedSection(e.target.value)}>
              {sections.map((sec: string) => <option key={sec} value={sec}>{sec}</option>)}
            </select>
          </label>
          {!entryOnly && (
          <div className="flex flex-wrap gap-2 ml-auto">
            {(["sem1", "sem2", "annual"] as CardKind[]).map(k => (
              <button key={k} onClick={() => downloadClass(k)} disabled={classStudents.length === 0 || !!classProgress}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#0f1e3d] text-[#0f1e3d] hover:bg-[#0f1e3d] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                {classProgress?.kind === k
                  ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />{classProgress.done}/{classProgress.total}</>
                  : <><Download className="w-3.5 h-3.5" />Class · {CARD_KIND_LABEL[k]}</>}
              </button>
            ))}
          </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs">
                <th className="px-3 py-2 text-left font-semibold">Roll</th>
                <th className="px-3 py-2 text-left font-semibold">Student</th>
                {!entryOnly && <th className="px-2 py-2 font-semibold">Sem 1 %</th>}
                {!entryOnly && <th className="px-2 py-2 font-semibold">Sem 2 %</th>}
                {!entryOnly && <th className="px-2 py-2 font-semibold">Attend.</th>}
                <th className="px-2 py-2 font-semibold text-cyan-700" title="From Marks Entry when PE is in the timetable; otherwise choose it here">PE</th>
                <th className="px-2 py-2 font-semibold text-cyan-700" title="From Marks Entry when Cursive is in the timetable; otherwise choose it here">Cursive</th>
                {EXTRA_FIELDS.map(f => <th key={f.key} className="px-2 py-2 font-semibold text-cyan-700 whitespace-nowrap">{f.label}</th>)}
                {!entryOnly && <th className="px-3 py-2 font-semibold text-right">Card</th>}
              </tr>
            </thead>
            <tbody>
              {summaries.map(({ student: s, sem1, sem2, attendance, pe, cursive, peFromMarks, cursiveFromMarks }: any) => (
                <tr key={s.id} className="border-t border-gray-100 hover:bg-gray-50/60">
                  <td className="px-3 py-2 text-gray-500">{s.rollNo || "—"}</td>
                  <td className="px-3 py-2 font-semibold text-gray-800 whitespace-nowrap">{s.name}</td>
                  {!entryOnly && <td className="px-2 py-2 text-center text-gray-600">{sem1 || "—"}</td>}
                  {!entryOnly && <td className="px-2 py-2 text-center text-gray-600">{sem2 || "—"}</td>}
                  {!entryOnly && <td className="px-2 py-2 text-center text-gray-600">{attendance || "—"}</td>}
                  {([["pe", pe, peFromMarks], ["cursive", cursive, cursiveFromMarks]] as const).map(([key, grade, fromMarks]) => (
                    <td key={key} className="px-1.5 py-1.5 text-center">
                      {fromMarks
                        ? <span className="inline-flex flex-col items-center text-gray-700 font-semibold" title="From Marks Entry">{grade || "—"}<span className="text-[10px] font-normal text-gray-400">from marks</span></span>
                        : <select aria-label={`${key === "pe" ? "PE" : "Cursive"} grade for ${s.name}`} className={`${selectCls} w-[4.5rem]`} value={sheet[s.id]?.[key] ?? ""}
                            onChange={e => setCell(s.id, key, e.target.value)}>
                            <option value="">—</option>
                            {GRADE_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                          </select>}
                    </td>
                  ))}
                  {EXTRA_FIELDS.map(f => (
                    <td key={f.key} className="px-1.5 py-1.5 text-center">
                      <select className={`${selectCls} w-[4.5rem]`} value={sheet[s.id]?.[f.key] ?? ""}
                        onChange={e => setCell(s.id, f.key, e.target.value)}>
                        <option value="">—</option>
                        {GRADE_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                    </td>
                  ))}
                  {!entryOnly && (
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <button onClick={() => setPreview({ student: s, kind: "annual" })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-cyan-700 hover:bg-cyan-50">
                      <Eye className="w-3.5 h-3.5" />Preview
                    </button>
                    <button onClick={() => downloadOne(s, "annual")} disabled={downloading === `${s.id}-annual`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0f1e3d] hover:bg-gray-100 disabled:opacity-50">
                      {downloading === `${s.id}-annual` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}PDF
                    </button>
                  </td>
                  )}
                </tr>
              ))}
              {classStudents.length === 0 && (
                <tr><td colSpan={13} className="px-4 py-10 text-center text-gray-400">No students in this class and section.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center gap-3 px-4 py-3 border-t border-gray-100 bg-gray-50/60">
          <button onClick={handleSave} disabled={saving || loading || classStudents.length === 0 || !dirty}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#0f1e3d] text-white hover:bg-[#1a2f5a] disabled:opacity-40 disabled:cursor-not-allowed">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Save grades
          </button>
          {loading && <span className="text-xs text-gray-400">Loading…</span>}
          {message && <span className={`text-sm font-semibold ${message.error ? "text-red-600" : "text-emerald-600"}`}>{message.text}</span>}
          {dirty && !message && <span className="text-xs text-amber-600">Unsaved changes</span>}
        </div>
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[94vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
              <div className="min-w-0">
                <p className="font-black text-gray-800 truncate">{preview.student.name}</p>
                <p className="text-xs text-gray-400">Report Card · {CARD_KIND_LABEL[preview.kind]}</p>
              </div>
              <div className="flex gap-1 ml-4">
                {(["sem1", "sem2", "annual"] as CardKind[]).map(k => (
                  <button key={k} onClick={() => setPreview({ student: preview.student, kind: k })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${preview.kind === k ? "bg-[#0f1e3d] text-white" : "text-gray-500 hover:bg-gray-100"}`}>
                    {CARD_KIND_LABEL[k]}
                  </button>
                ))}
              </div>
              <button onClick={() => downloadOne(preview.student, preview.kind)}
                className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#0f1e3d] text-white hover:bg-[#1a2f5a]">
                <Download className="w-3.5 h-3.5" />Download PDF
              </button>
              <button onClick={() => setPreview(null)} className="p-2 rounded-lg text-gray-400 hover:bg-gray-100"><X className="w-4 h-4" /></button>
            </div>
            <div className="overflow-auto p-4 bg-gray-100 flex-1 flex justify-center">
              {previewBusy || !previewUrl
                ? <Loader2 className="w-6 h-6 animate-spin text-gray-400 my-20" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={previewUrl} alt="Report card preview" className="w-full max-w-[640px] h-auto shadow-lg bg-white" />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
