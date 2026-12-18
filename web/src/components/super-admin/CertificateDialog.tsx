"use client";
import { useEffect, useState } from "react";
import { X, Eye, Download } from "lucide-react";
import type { Student } from "@/context/SuperAdminDataContext";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { defaultExtras, schoolFromSettings, sanitizeExtras, SCHOOL_SETTING_KEYS, MAX_ROWS, type CertExtras } from "@/lib/certificateExtras";

export type CertKind = "rural" | "371j";
const TITLE: Record<CertKind, string> = { rural: "Rural Candidate Study Certificate (Namune-2)", "371j": "Study Certificate, Article 371(J) (Annexure-C)" };

const inputCls = "w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs text-gray-400 mb-0.5">{label}</span>{children}</label>;
}

// Asks for what the student record does not hold, prefilled from the record and the school's Settings, then hands the finished
// details to the caller (preview or download). Nothing typed here is saved to the student; only the school address and
// headmaster can be saved as the school's default (super admin).
export function CertificateDialog({ kind, student, onClose, onPreview, onDownload }: {
  kind: CertKind; student: Student; onClose: () => void;
  onPreview: (x: CertExtras) => Promise<void>; onDownload: (x: CertExtras) => Promise<void>;
}) {
  const { classList, academicYear, currentUser } = useSchoolData();
  const isSuperAdmin = currentUser.role === "super_admin";
  const [x, setX] = useState<CertExtras | null>(null);
  const [busy, setBusy] = useState<"preview" | "download" | null>(null);
  const [saveSchool, setSaveSchool] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      let settings: Record<string, string> = {};
      try { settings = (await (await fetch("/api/super-admin/system-settings", { cache: "no-store" })).json()).settings || {}; } catch { /* defaults */ }
      const className = classList.find(c => c.id === student.class)?.name ?? student.class ?? "";
      if (alive) setX(defaultExtras(student, className, academicYear, schoolFromSettings(settings), new Date()));
    })();
    return () => { alive = false; };
  }, [student, classList, academicYear]);

  if (!x) return null;
  const set = (patch: Partial<CertExtras>) => setX({ ...x, ...patch });
  const setSchool = (patch: Partial<CertExtras["school"]>) => setX({ ...x, school: { ...x.school, ...patch } });
  const run = async (what: "preview" | "download") => {
    setBusy(what); setError("");
    try {
      const clean = sanitizeExtras(x);
      if (saveSchool && isSuperAdmin) {
        const keys = (Object.keys(SCHOOL_SETTING_KEYS) as (keyof typeof SCHOOL_SETTING_KEYS)[]).map(k => [SCHOOL_SETTING_KEYS[k], clean.school[k]] as [string, string]);
        for (const [key, value] of keys) {
          if (!value) continue;
          await fetch("/api/super-admin/system-settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, value }) });
        }
      }
      await (what === "preview" ? onPreview(clean) : onDownload(clean));
    } catch { setError("Could not create the certificate. Please try again."); }
    finally { setBusy(null); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" role="dialog" aria-label={TITLE[kind]}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between rounded-t-2xl">
          <p className="font-black text-gray-800 text-sm">{TITLE[kind]}</p>
          <button onClick={onClose} aria-label="Close" className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-gray-500">The certificate is printed in Kannada. The student&apos;s name, father, village, taluk and district come from the Kannada details saved on the student (use <b>Edit</b> on the certificate card to correct them); date of birth and admission details come from the record. Check or complete the rest below; nothing here changes the student&apos;s record.</p>
          <div className="text-xs bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 text-gray-700">
            <span className="text-gray-400">Student: </span>{x.kn.name} · <span className="text-gray-400">Father: </span>{x.kn.father} · <span className="text-gray-400">Village: </span>{x.kn.village}, {x.kn.taluk}, {x.kn.district}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {kind === "rural" && <>
              <Field label="Studied from class"><input className={inputCls} value={x.classFrom} onChange={e => set({ classFrom: e.target.value })} maxLength={30} /></Field>
              <Field label="Studied up to class"><input className={inputCls} value={x.classTo} onChange={e => set({ classTo: e.target.value })} maxLength={30} /></Field>
              <Field label="Year of the exam passed"><input className={inputCls} value={x.yearPassed} onChange={e => set({ yearPassed: e.target.value })} maxLength={20} /></Field>
              <Field label="Date of leaving the school"><input type="date" className={inputCls} value={x.leavingDate} onChange={e => set({ leavingDate: e.target.value })} /></Field>
            </>}
            <Field label="Place"><input className={inputCls} value={x.place} onChange={e => set({ place: e.target.value })} maxLength={60} /></Field>
            <Field label="Date of issue"><input type="date" className={inputCls} value={x.issueDate} onChange={e => set({ issueDate: e.target.value })} /></Field>
          </div>

          <div>
            <p className="text-xs font-bold text-gray-600 mb-2">The school (in Kannada)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="School name (Kannada)"><input className={inputCls} value={x.school.name} onChange={e => setSchool({ name: e.target.value })} maxLength={100} /></Field>
              <Field label="Village / town"><input className={inputCls} value={x.school.village} onChange={e => setSchool({ village: e.target.value })} maxLength={60} /></Field>
              <Field label="Taluk"><input className={inputCls} value={x.school.taluk} onChange={e => setSchool({ taluk: e.target.value })} maxLength={60} /></Field>
              <Field label="District"><input className={inputCls} value={x.school.district} onChange={e => setSchool({ district: e.target.value })} maxLength={60} /></Field>
              <Field label="Head master / principal"><input className={inputCls} value={x.school.headmaster} onChange={e => setSchool({ headmaster: e.target.value })} maxLength={80} /></Field>
            </div>
            {isSuperAdmin && <label className="flex items-center gap-2 mt-2 text-xs text-gray-600"><input type="checkbox" checked={saveSchool} onChange={e => setSaveSchool(e.target.checked)} /> Save the school details as the default for every certificate</label>}
          </div>

          {kind === "371j" && <>
            <div>
              <p className="text-xs font-bold text-gray-600 mb-2">Classes studied (up to {MAX_ROWS})</p>
              {Array.from({ length: MAX_ROWS }, (_, i) => x.rows[i] ?? { cls: "", from: "", to: "", ref: "" }).map((r, i) => (
                <div key={i} className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                  <input aria-label={`Class ${i + 1}`} placeholder="Class / stage" className={inputCls} value={r.cls} maxLength={40} onChange={e => setRow2(i, { cls: e.target.value })} />
                  <input aria-label={`From ${i + 1}`} type="date" className={inputCls} value={r.from} onChange={e => setRow2(i, { from: e.target.value })} />
                  <input aria-label={`To ${i + 1}`} type="date" className={inputCls} value={r.to} onChange={e => setRow2(i, { to: e.target.value })} />
                  <input aria-label={`Record ${i + 1}`} placeholder="Record reference" className={inputCls} value={r.ref} maxLength={30} onChange={e => setRow2(i, { ref: e.target.value })} />
                </div>
              ))}
            </div>
            <div>
              <p className="text-xs font-bold text-gray-600 mb-2">Examinations passed (up to {MAX_ROWS})</p>
              {Array.from({ length: MAX_ROWS }, (_, i) => x.exams[i] ?? { cls: "", year: "", result: "", ref: "" }).map((r, i) => (
                <div key={i} className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                  <input aria-label={`Exam class ${i + 1}`} placeholder="Class / exam" className={inputCls} value={r.cls} maxLength={40} onChange={e => setExam2(i, { cls: e.target.value })} />
                  <input aria-label={`Exam year ${i + 1}`} placeholder="Year" className={inputCls} value={r.year} maxLength={20} onChange={e => setExam2(i, { year: e.target.value })} />
                  <select aria-label={`Exam result ${i + 1}`} className={inputCls} value={r.result} onChange={e => setExam2(i, { result: e.target.value })}>
                    <option value="">Result</option><option value="ಉತ್ತೀರ್ಣ">Passed (ಉತ್ತೀರ್ಣ)</option><option value="ಅನುತ್ತೀರ್ಣ">Failed (ಅನುತ್ತೀರ್ಣ)</option>
                  </select>
                  <input aria-label={`Exam record ${i + 1}`} placeholder="Record reference" className={inputCls} value={r.ref} maxLength={30} onChange={e => setExam2(i, { ref: e.target.value })} />
                </div>
              ))}
            </div>
          </>}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <div className="flex gap-3 justify-end px-5 py-4 border-t border-gray-100">
          <button onClick={() => run("preview")} disabled={busy !== null} className="flex items-center gap-1.5 px-4 py-2 border border-blue-200 text-blue-700 rounded-xl text-sm font-semibold hover:bg-blue-50 disabled:opacity-60"><Eye className="w-4 h-4" /> {busy === "preview" ? "Rendering..." : "Preview"}</button>
          <button onClick={() => run("download")} disabled={busy !== null} className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"><Download className="w-4 h-4" /> {busy === "download" ? "Preparing..." : "Download"}</button>
        </div>
      </div>
    </div>
  );

  // rows that were never typed in are created on first edit
  function setRow2(i: number, patch: Partial<CertExtras["rows"][number]>) {
    const rows = Array.from({ length: Math.max(x!.rows.length, i + 1) }, (_, j) => x!.rows[j] ?? { cls: "", from: "", to: "", ref: "" });
    rows[i] = { ...rows[i], ...patch };
    set({ rows });
  }
  function setExam2(i: number, patch: Partial<CertExtras["exams"][number]>) {
    const exams = Array.from({ length: Math.max(x!.exams.length, i + 1) }, (_, j) => x!.exams[j] ?? { cls: "", year: "", result: "", ref: "" });
    exams[i] = { ...exams[i], ...patch };
    set({ exams });
  }
}
