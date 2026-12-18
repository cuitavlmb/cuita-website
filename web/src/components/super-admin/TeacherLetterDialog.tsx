"use client";
import { useMemo, useState } from "react";
import { X, Eye, Download } from "lucide-react";
import { useSchoolData, type Teacher, type ClassItem } from "@/context/SuperAdminDataContext";
import { defaultLetterExtras, sanitizeLetterExtras, type LetterExtras } from "@/lib/teacherLetterExtras";
import type { LetterTeacher } from "@/lib/teacherServiceLetterPdf";

const inputCls = "w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs text-gray-400 mb-0.5">{label}</span>{children}</label>;
}

// The teacher's service / experience letter (super admin only). The teacher record has no end date, designation or he / she, so
// they are asked here, prefilled; nothing typed is saved on the teacher. Preview shows the page, Download saves the PDF.
export function TeacherLetterDialog({ teacher, onClose }: { teacher: Teacher; onClose: () => void }) {
  const { classList } = useSchoolData();
  const source: LetterTeacher = useMemo(() => {
    const order = new Map(classList.map((c: ClassItem, i: number) => [c.id, i]));
    const ids = [...(teacher.classes ?? [])].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999));
    const subjects = teacher.subjects?.length ? teacher.subjects : String(teacher.subject ?? "").split(",").map(s => s.trim()).filter(Boolean);
    return {
      name: teacher.name, school: teacher.school, subjects,
      classes: ids.map(id => classList.find((c: ClassItem) => c.id === id)?.name ?? id), joiningDate: (teacher.joiningDate ?? "").split("T")[0],
    };
  }, [teacher, classList]);
  const [x, setX] = useState<LetterExtras>(() => defaultLetterExtras({ joiningDate: teacher.joiningDate }, "", new Date()));
  const [busy, setBusy] = useState<"preview" | "download" | null>(null);
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const set = (patch: Partial<LetterExtras>) => setX({ ...x, ...patch });

  const run = async (what: "preview" | "download") => {
    setBusy(what); setError("");
    try {
      const clean = sanitizeLetterExtras(x);
      const lib = await import("@/lib/teacherServiceLetterPdf");
      if (what === "preview") setPreviewUrl((await lib.renderTeacherServiceLetterCanvas(source, clean)).toDataURL("image/png"));
      else await lib.generateTeacherServiceLetterPDF(source, clean);
    } catch { setError("Could not create the letter. Please try again."); }
    finally { setBusy(null); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" role="dialog" aria-label="Service / Experience Letter">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between rounded-t-2xl">
          <p className="font-black text-gray-800 text-sm">Service / Experience Letter — {teacher.name}</p>
          <button onClick={onClose} aria-label="Close" className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-gray-500">
            The letter uses the teacher&apos;s name, subjects ({source.subjects.length ? source.subjects.join(", ") : "none recorded"}) and classes
            ({source.classes.length ? source.classes.join(", ") : "none recorded"}) from the record. Check or complete the rest; nothing here is saved on the teacher.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Employment start date"><input type="date" className={inputCls} value={x.startDate} onChange={e => set({ startDate: e.target.value })} /></Field>
            <Field label="Employment end date (empty = still working, 'till date')"><input type="date" className={inputCls} value={x.endDate} onChange={e => set({ endDate: e.target.value })} /></Field>
            <Field label="Designation (optional)"><input className={inputCls} value={x.designation} maxLength={60} onChange={e => set({ designation: e.target.value })} /></Field>
            <Field label="Refer to the teacher as">
              <select className={inputCls} value={x.pronoun} onChange={e => set({ pronoun: e.target.value as LetterExtras["pronoun"] })}>
                <option value="they">They / their</option><option value="he">He / his</option><option value="she">She / her</option>
              </select>
            </Field>
            <Field label="Signed by (name)"><input className={inputCls} value={x.signatoryName} maxLength={80} onChange={e => set({ signatoryName: e.target.value })} /></Field>
            <Field label="Signed by (title)"><input className={inputCls} value={x.signatoryTitle} maxLength={60} onChange={e => set({ signatoryTitle: e.target.value })} /></Field>
            <Field label="Date of the letter"><input type="date" className={inputCls} value={x.issueDate} onChange={e => set({ issueDate: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm text-gray-700 mt-5"><input type="checkbox" checked={x.includeClasses} onChange={e => set({ includeClasses: e.target.checked })} /> Mention the classes taught</label>
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <div className="flex gap-3 justify-end px-5 py-4 border-t border-gray-100">
          <button onClick={() => run("preview")} disabled={busy !== null} className="flex items-center gap-1.5 px-4 py-2 border border-blue-200 text-blue-700 rounded-xl text-sm font-semibold hover:bg-blue-50 disabled:opacity-60"><Eye className="w-4 h-4" /> {busy === "preview" ? "Rendering..." : "Preview"}</button>
          <button onClick={() => run("download")} disabled={busy !== null} className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"><Download className="w-4 h-4" /> {busy === "download" ? "Preparing..." : "Download"}</button>
        </div>
      </div>
      {previewUrl && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4" onClick={() => setPreviewUrl(null)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <p className="font-black text-gray-800 text-sm">Service / Experience Letter — Preview</p>
              <button onClick={() => setPreviewUrl(null)} aria-label="Close preview" className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="overflow-auto p-4 bg-gray-50"><img src={previewUrl} alt="Service letter preview" className="w-full rounded-lg border border-gray-200 shadow-sm" /></div>
            <div className="flex gap-3 justify-end px-5 py-3 border-t border-gray-100">
              <button onClick={() => setPreviewUrl(null)} className="px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-50">Close</button>
              <button onClick={() => run("download")} disabled={busy !== null} className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"><Download className="w-4 h-4" /> Download</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
