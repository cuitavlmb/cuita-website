"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RULES, schoolDate } from "@/config/school.config";
import { CheckCircle, XCircle, Save, RotateCcw, Search, AlertCircle, Users, CalendarDays, X } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import PersonAvatar from "@/components/shared/PersonAvatar";
import { HALF_DAY_ABSENT, staffAttShort, type StaffAttStatus } from "@/lib/staffAttendance";

// Teacher / Staff attendance for the super admin and the accountant: mark each teacher or staff member Present / Absent per day,
// and look back. Choosing Absent asks whether it is a full day (FA, stored "Absent") or a half day (HA, stored "Half Day Absent").
// Staff rows are mapped onto the same fields (staff id -> teacher_id, role -> subject) so one screen serves both.
type Status = StaffAttStatus;

// colours of each status: [selected button / badge, day list pill]
const TONE: Record<Status, { badge: string; btn: string; pill: string }> = {
  "Present": { badge: "bg-emerald-100 border-emerald-200 text-emerald-700", btn: "bg-emerald-500 border-emerald-500 text-white", pill: "bg-emerald-100 text-emerald-700" },
  "Absent": { badge: "bg-red-100 border-red-200 text-red-700", btn: "bg-red-500 border-red-500 text-white", pill: "bg-red-100 text-red-700" },
  "Half Day Absent": { badge: "bg-amber-100 border-amber-200 text-amber-700", btn: "bg-amber-500 border-amber-500 text-white", pill: "bg-amber-100 text-amber-700" },
};
const statusText = (s: Status) => s === "Present" ? "Present" : s === "Absent" ? "Full day absent (FA)" : "Half day absent (HA)";
interface Row { teacher_id: number; name: string; code: string; subject: string; status: Status | null }
interface Rec { teacher_id: number; date: string; status: Status }

const today = () => schoolDate();

export function TeacherAttendance() {
  const { currentUser } = useSchoolData();
  const confirm = useConfirm();
  const [tab, setTab] = useState<"mark" | "view">("mark");
  const [date, setDate] = useState(today());
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [local, setLocal] = useState<Record<number, Status>>({});
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [records, setRecords] = useState<Rec[]>([]);
  const [viewTeacher, setViewTeacher] = useState<number | null>(null);
  const [kind, setKind] = useState<"teacher" | "staff">("teacher");
  // the people waiting for the "full day or half day?" answer after Absent was chosen (one person, or everyone shown)
  const [askAbsent, setAskAbsent] = useState<{ ids: number[]; who: string } | null>(null);
  const noun = kind === "teacher" ? "teachers" : "staff";

  const showToast = (ok: boolean, text: string) => { setToast({ ok, text }); setTimeout(() => setToast(null), 4000); };

  const loadDay = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/super-admin/${kind}-attendance?date=${date}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Could not load ${noun}`);
      setRows(((kind === "teacher" ? data.teachers : data.staff) || []).map((r: any) => ({ ...r, teacher_id: r.person_id ?? r.teacher_id ?? r.staff_id, subject: r.subject ?? r.role ?? "" })));
      setLocal({});
      setEditing(false);
    } catch (e: any) {
      showToast(false, e.message || `Could not load ${noun}`);
    } finally {
      setLoading(false);
    }
  }, [date, kind, noun]);
  useEffect(() => { void loadDay(); }, [loadDay]);

  const loadRecords = useCallback(async () => {
    try {
      const res = await fetch(`/api/super-admin/${kind}-attendance`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok) setRecords((data.records || []).map((r: any) => ({ ...r, teacher_id: r.person_id ?? r.teacher_id ?? r.staff_id })));
    } catch { /* shown as empty */ }
  }, [kind]);
  useEffect(() => { if (tab === "view") void loadRecords(); }, [tab, loadRecords]);

  const hasSaved = rows.some(r => r.status);
  const locked = hasSaved && !editing;
  const statusOf = (r: Row): Status => local[r.teacher_id] ?? r.status ?? "Present";
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => !q || r.name.toLowerCase().includes(q) || (r.code || "").toLowerCase().includes(q));
  }, [rows, search]);
  const present = shown.filter(r => statusOf(r) === "Present").length;
  const fullAbsent = shown.filter(r => statusOf(r) === "Absent").length;
  const halfAbsent = shown.filter(r => statusOf(r) === HALF_DAY_ABSENT).length;

  const setMany = (ids: number[], st: Status) => { const m: Record<number, Status> = {}; ids.forEach(id => { m[id] = st; }); setLocal(prev => ({ ...prev, ...m })); };
  const markAll = (st: Status) => setMany(shown.map(r => r.teacher_id), st);
  const answerAbsent = (st: Status) => { if (askAbsent) setMany(askAbsent.ids, st); setAskAbsent(null); };

  const save = async () => {
    const ok = await confirm(`Save teacher attendance for ${date}?\n\nPresent: ${present}   Full day absent (FA): ${fullAbsent}   Half day absent (HA): ${halfAbsent}   Total: ${shown.length}${hasSaved ? "\n\nThe existing record will be updated." : ""}`);
    if (!ok) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/${kind}-attendance`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, markedBy: currentUser.name, entries: rows.map(r => ({ [kind === "teacher" ? "teacherId" : "staffId"]: r.teacher_id, status: statusOf(r) })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save attendance");
      showToast(true, `Attendance saved — ${present} present, ${fullAbsent} FA, ${halfAbsent} HA`);
      await loadDay();
    } catch (e: any) {
      showToast(false, e.message || "Failed to save attendance");
    } finally {
      setSaving(false);
    }
  };

  // ---- View Records
  const summary = (id: number) => {
    const mine = records.filter(r => r.teacher_id === id);
    const p = mine.filter(r => r.status === "Present").length;
    const fa = mine.filter(r => r.status === "Absent").length;
    const ha = mine.filter(r => r.status === HALF_DAY_ABSENT).length;
    // a half day absent is half a day present
    return { total: mine.length, present: p, fa, ha, pct: mine.length ? Math.round(((p + ha / 2) / mine.length) * 100) : 0 };
  };
  const picked = rows.find(r => r.teacher_id === viewTeacher) ?? null;

  return (
    <div className="space-y-3">
      {toast && (
        <div className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm font-semibold border ${toast.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-800"}`}>
          {toast.ok ? <CheckCircle className="w-4 h-4 text-emerald-500" /> : <AlertCircle className="w-4 h-4 text-red-500" />}
          <span className="flex-1">{toast.text}</span>
          <button onClick={() => setToast(null)} className="text-gray-400 hover:text-gray-600"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-1 flex gap-1">
        {([["mark", "Mark Attendance"], ["view", "View Records"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all ${tab === k ? "bg-purple-600 text-white shadow-sm" : "text-gray-500 hover:bg-gray-50"}`}>{label}</button>
        ))}
      </div>

      <div className="flex gap-1">
        {([["teacher", "Teachers"], ["staff", "Staff"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => { if (k === kind) return; setKind(k); setRows([]); setRecords([]); setLocal({}); setViewTeacher(null); setSearch(""); }}
            className={`px-4 py-1.5 text-sm font-semibold rounded-lg border transition-all ${kind === k ? "bg-fuchsia-600 border-fuchsia-600 text-white" : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"}`}>{label}</button>
        ))}
      </div>

      {tab === "mark" && (
        <>
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3 grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Date</label>
              <input type="date" value={date} max={today()} onChange={e => e.target.value && setDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-400 mb-1">Search</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or ID…"
                  className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400" />
              </div>
            </div>
          </div>

          {loading ? <p className="text-center text-sm text-gray-400 py-8">Loading {noun}…</p> : rows.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-10"><Users className="w-8 h-8 text-gray-200 mb-2" /><p className="text-gray-400 text-sm">No {noun} found</p></div>
          ) : (
            <>
              {hasSaved && (
                <div className={`border rounded-xl px-4 py-3 flex items-center gap-2.5 ${locked ? "bg-amber-50 border-amber-200" : "bg-blue-50 border-blue-200"}`}>
                  <AlertCircle className={`w-4 h-4 ${locked ? "text-amber-500" : "text-blue-500"}`} />
                  <div className="flex-1">
                    <p className={`text-sm font-bold ${locked ? "text-amber-800" : "text-blue-800"}`}>{locked ? "Attendance already marked" : "Editing attendance"}</p>
                    <p className={`text-xs ${locked ? "text-amber-600" : "text-blue-600"}`}>{locked ? "Attendance for this date is already saved." : "You are editing saved attendance. Save again to update."}</p>
                  </div>
                  <button onClick={() => { setEditing(!locked ? false : true); setLocal({}); }} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold">{locked ? "Edit" : "Cancel"}</button>
                </div>
              )}
              {!locked && (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-3 py-2 flex items-center gap-3 flex-wrap">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1"><CheckCircle className="w-3.5 h-3.5" /> Present: {present}</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1"><XCircle className="w-3.5 h-3.5" /> FA: {fullAbsent}</span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1"><XCircle className="w-3.5 h-3.5" /> HA: {halfAbsent}</span>
                  <span className="text-xs text-gray-400">/ {shown.length}</span>
                  <div className="ml-auto flex items-center gap-1.5">
                    <span className="text-xs text-gray-400">Mark all:</span>
                    <button onClick={() => markAll("Present")} className="px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700">Present</button>
                    <button onClick={() => setAskAbsent({ ids: shown.map(r => r.teacher_id), who: `all ${shown.length} ${noun} shown` })} className="px-2.5 py-1 text-xs font-semibold rounded-md bg-red-50 border border-red-200 text-red-700">Absent</button>
                  </div>
                </div>
              )}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-3 py-2 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-600">{kind === "teacher" ? "Teachers" : "Staff"} · {date}</span>
                  <span className="text-xs text-gray-400">{shown.length} {noun}</span>
                </div>
                <div className="divide-y divide-gray-50">
                  {shown.map(r => {
                    const st = statusOf(r);
                    const isP = st === "Present";
                    return (
                      <div key={r.teacher_id} className="flex items-center gap-2.5 px-3 py-2">
                        <PersonAvatar personId={r.code} name={r.name} size="sm" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-gray-800 truncate">{r.name}</p>
                          <p className="text-xs text-gray-400">{r.code}{r.subject ? ` · ${r.subject}` : ""}</p>
                        </div>
                        {locked ? (
                          <span title={statusText(st)} className={`px-2.5 py-1 rounded-lg text-xs font-black border-2 ${TONE[st].badge}`}>{staffAttShort(st)}</span>
                        ) : (
                          <div className="flex gap-1">
                            <button onClick={() => setLocal(p => ({ ...p, [r.teacher_id]: "Present" }))} className={`w-8 h-8 rounded-lg text-xs font-black border-2 ${isP ? "bg-emerald-500 border-emerald-500 text-white" : "bg-white border-gray-200 text-gray-400 hover:border-emerald-300"}`}>P</button>
                            <button onClick={() => setAskAbsent({ ids: [r.teacher_id], who: r.name })} title={isP ? "Absent: full day or half day" : statusText(st)}
                              className={`min-w-8 h-8 px-1 rounded-lg text-xs font-black border-2 ${!isP ? TONE[st].btn : "bg-white border-gray-200 text-gray-400 hover:border-red-300"}`}>{isP ? "A" : staffAttShort(st)}</button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="px-3 py-2.5 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs text-gray-500 font-semibold">{present}/{shown.length} Present{halfAbsent ? ` · ${halfAbsent} half day` : ""} ({shown.length ? Math.round(((present + halfAbsent / 2) / shown.length) * 100) : 0}%)</span>
                  {!locked && (
                    <div className="flex gap-2">
                      <button onClick={() => setLocal({})} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-xs font-semibold"><RotateCcw className="w-3.5 h-3.5" /> Reset</button>
                      <button onClick={save} disabled={saving} className="flex items-center gap-1.5 px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold disabled:opacity-60"><Save className="w-3.5 h-3.5" />{saving ? "Saving…" : "Save Attendance"}</button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}

      {tab === "view" && (
        <>
          {picked ? (
            <div className="space-y-3">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
                <div className="flex items-center gap-3 mb-3">
                  <PersonAvatar personId={picked.code} name={picked.name} size="sm" />
                  <div className="flex-1 min-w-0"><p className="font-black text-gray-800 text-sm truncate">{picked.name}</p><p className="text-xs text-gray-400">{picked.code}</p></div>
                  <button onClick={() => setViewTeacher(null)} className="p-1.5 text-gray-400 hover:bg-gray-100 rounded-lg"><X className="w-4 h-4" /></button>
                </div>
                {(() => { const s = summary(picked.teacher_id); return (
                  <div className="grid grid-cols-5 gap-2">
                    {[{ l: "Days", v: s.total, c: "text-blue-600", b: "bg-blue-50" }, { l: "Present", v: s.present, c: "text-emerald-600", b: "bg-emerald-50" }, { l: "FA", v: s.fa, c: "text-red-600", b: "bg-red-50" }, { l: "HA", v: s.ha, c: "text-amber-600", b: "bg-amber-50" }, { l: "Attd %", v: `${s.pct}%`, c: s.pct>=RULES.attendanceMinPercent ? "text-emerald-600" : "text-red-600", b: s.pct>=RULES.attendanceMinPercent ? "bg-emerald-50" : "bg-red-50" }].map(i => (
                      <div key={i.l} className={`${i.b} rounded-lg p-2 text-center`}><p className="text-xs text-gray-400">{i.l}</p><p className={`text-lg font-black ${i.c}`}>{i.v}</p></div>
                    ))}
                  </div>
                ); })()}
              </div>
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-3 py-2 border-b border-gray-100 bg-gray-50"><span className="text-xs font-bold text-gray-600">Day-by-Day Records</span></div>
                <div className="divide-y divide-gray-50">
                  {records.filter(r => r.teacher_id === picked.teacher_id).map(r => (
                    <div key={r.date} className="flex items-center gap-3 px-3 py-2"><CalendarDays className="w-3.5 h-3.5 text-gray-300" /><span className="text-sm text-gray-700 flex-1">{r.date}</span>
                      <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${(TONE[r.status] ?? TONE.Absent).pill}`}>{r.status === "Present" ? "P" : staffAttShort(r.status) || r.status} · {TONE[r.status] ? statusText(r.status) : r.status}</span></div>
                  ))}
                  {records.filter(r => r.teacher_id === picked.teacher_id).length === 0 && <p className="text-center text-sm text-gray-400 py-6">No attendance records found</p>}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-3 py-2 border-b border-gray-100 bg-gray-50 flex items-center justify-between"><span className="text-xs font-bold text-gray-600">{kind === "teacher" ? "Teacher" : "Staff"} Attendance Summary</span><span className="text-xs text-gray-400">{records.length} records</span></div>
              {records.length === 0 ? <p className="text-center text-sm text-gray-400 py-10">No attendance records found</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[480px]">
                    <thead><tr className="border-b border-gray-100 bg-gray-50">
                      <th className="text-left px-3 py-2 text-xs font-semibold text-gray-400">{kind === "teacher" ? "Teacher" : "Staff"}</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-gray-400">Days</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-emerald-600">Present</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-red-600" title="Full day absent">FA</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-amber-600" title="Half day absent">HA</th>
                      <th className="text-center px-2 py-2 text-xs font-semibold text-gray-400">%</th>
                    </tr></thead>
                    <tbody>
                      {rows.map(t => { const s = summary(t.teacher_id); return (
                        <tr key={t.teacher_id} className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer" onClick={() => setViewTeacher(t.teacher_id)}>
                          <td className="px-3 py-2"><p className="font-semibold text-gray-800">{t.name}</p><p className="text-xs text-gray-400">{t.code}</p></td>
                          <td className="px-2 py-2 text-center font-semibold text-gray-600">{s.total}</td>
                          <td className="px-2 py-2 text-center font-semibold text-emerald-600">{s.present}</td>
                          <td className="px-2 py-2 text-center font-semibold text-red-600">{s.fa}</td>
                          <td className="px-2 py-2 text-center font-semibold text-amber-600">{s.ha}</td>
                          <td className="px-2 py-2 text-center"><span className={`text-xs font-bold px-2 py-0.5 rounded-full ${s.pct>=RULES.attendanceMinPercent ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{s.pct}%</span></td>
                        </tr>
                      ); })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {askAbsent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setAskAbsent(null)}>
          <div role="dialog" aria-modal="true" aria-label="Absent for full day or half day" className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-5" onClick={e => e.stopPropagation()}>
            <p className="text-base font-black text-gray-800">Absent: full day or half day?</p>
            <p className="text-xs text-gray-500 mt-1 mb-4">For {askAbsent.who} on {date}. A half day takes only half a day's salary.</p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => answerAbsent("Absent")} className="py-3 rounded-xl border-2 border-red-200 bg-red-50 text-red-700 font-black text-sm hover:bg-red-100">
                Full day leave<span className="block text-xs font-semibold">FA</span></button>
              <button onClick={() => answerAbsent(HALF_DAY_ABSENT)} className="py-3 rounded-xl border-2 border-amber-200 bg-amber-50 text-amber-700 font-black text-sm hover:bg-amber-100">
                Half day leave<span className="block text-xs font-semibold">HA</span></button>
            </div>
            <button onClick={() => setAskAbsent(null)} className="mt-3 w-full py-2 text-sm font-semibold text-gray-500 hover:bg-gray-50 rounded-lg">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
