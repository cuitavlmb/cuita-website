"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BellRing, ChevronRight, ArrowLeft, Send, AlertCircle, CheckCircle, Wallet, X } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { TRIGGER_EVENTS, inr } from "@/lib/notifyTriggers";

// Trigger Notification (super admin and accountant): the notifications the office can send on demand. The first screen lists
// the events; each event opens its own screen. Today: Pending Fee Reminder.
export function TriggerNotification() {
  const [open, setOpen] = useState<string | null>(null);
  if (open === "pending-fee") return <PendingFeeReminder onBack={() => setOpen(null)} />;
  return (
    <div className="space-y-4 max-w-4xl">
      <div><h2 className="text-xl font-black text-gray-800 flex items-center gap-2"><BellRing className="w-5 h-5 text-rose-500" /> Trigger Notification</h2>
        <p className="text-sm text-gray-500">Send a notification to parents now. Pick an event.</p></div>
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 text-xs font-bold text-gray-500 uppercase tracking-wide">Events</div>
        {TRIGGER_EVENTS.map(ev => (
          <button key={ev.key} onClick={() => setOpen(ev.key)} className="w-full flex items-center gap-3 px-4 py-4 text-left hover:bg-rose-50/50 border-b border-gray-50 last:border-0">
            <span className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0"><Wallet className="w-5 h-5 text-amber-700" /></span>
            <span className="flex-1 min-w-0"><span className="block font-bold text-gray-800">{ev.title}</span><span className="block text-xs text-gray-500">{ev.description}</span></span>
            <ChevronRight className="w-4 h-4 text-gray-400" />
          </button>
        ))}
      </div>
    </div>
  );
}

interface Row { id: number; studentId: string; name: string; classId: string; className: string; section: string; totalFee: number; paid: number; pending: number; hasParentPhone: boolean; hasApp?: boolean }
interface LastSent { class_id: string | null; section: string | null; sent_count: number; sent_by: string; sent_at: string }

function PendingFeeReminder({ onBack }: { onBack: () => void }) {
  const { classList } = useSchoolData();
  const confirm = useConfirm();
  const [cls, setCls] = useState("all");
  const [section, setSection] = useState("all");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [lastSent, setLastSent] = useState<LastSent | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState("");

  const sections = useMemo(() => classList.find(c => c.id === cls)?.sections ?? [], [classList, cls]);
  const scopeLabel = cls === "all" ? "All classes" : `${classList.find(c => c.id === cls)?.name ?? cls}${section !== "all" ? ` ${section}` : " (all sections)"}`;

  const load = useCallback(async () => {
    setRows(null); setError("");
    try {
      const r = await fetch(`/api/super-admin/notification-triggers/pending-fees?class=${encodeURIComponent(cls)}&section=${encodeURIComponent(section)}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load the pending fees");
      setRows(d.rows || []); setLastSent(d.lastSent ?? null);
    } catch (e: any) { setError(e.message || "Could not load the pending fees"); setRows([]); }
  }, [cls, section]);
  useEffect(() => { void load(); }, [load]);

  const due = (rows ?? []).filter(r => r.pending > 0);
  const total = due.reduce((a, r) => a + r.pending, 0);
  const reach = due.filter(r => r.hasParentPhone).length;

  const trigger = async () => {
    if (!(await confirm(`Send a fee reminder to the parents of ${reach} student${reach === 1 ? "" : "s"} with a pending fee?\n\n${scopeLabel} · total pending ${inr(total)}\nStudents with no pending fee are not notified.`))) return;
    setSending(true); setDone(""); setError("");
    try {
      const r = await fetch("/api/super-admin/notification-triggers/pending-fees", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ class: cls, section }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not send the reminders");
      setDone(`Reminder sent to the parents of ${d.sent} student${d.sent === 1 ? "" : "s"}. ${d.skippedNoDues} had no pending fee${d.skippedNoPhone ? `; ${d.skippedNoPhone} have no parent phone number` : ""}.`);
      setLastSent(d.lastSent ?? null);
    } catch (e: any) { setError(e.message || "Could not send the reminders"); }
    finally { setSending(false); }
  };

  const sel = "px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-rose-300";
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={onBack} aria-label="Back to events" className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"><ArrowLeft className="w-5 h-5" /></button>
        <div><h2 className="text-xl font-black text-gray-800">Pending Fee Reminder</h2>
          <p className="text-xs text-gray-500">Only parents of students with a pending fee get the reminder.</p></div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-end gap-3">
        <div><label htmlFor="trg-class" className="block text-xs font-semibold text-gray-500 mb-1">Class</label>
          <select id="trg-class" value={cls} onChange={e => { setCls(e.target.value); setSection("all"); setDone(""); }} className={sel}>
            <option value="all">All classes</option>
            {classList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
        {cls !== "all" && (
          <div><label htmlFor="trg-section" className="block text-xs font-semibold text-gray-500 mb-1">Section</label>
            <select id="trg-section" value={section} onChange={e => { setSection(e.target.value); setDone(""); }} className={sel}>
              <option value="all">All sections</option>
              {sections.map(s => <option key={s} value={s}>Section {s}</option>)}
            </select></div>
        )}
        <div className="flex gap-2 flex-wrap ml-auto text-xs font-semibold">
          <span className="px-2.5 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-gray-600">Students: {rows?.length ?? "…"}</span>
          <span className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">With pending fee: {due.length}</span>
          <span className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">Total pending: {inr(total)}</span>
          <span className="px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700" title="Parents who have the app with notifications on get it on the phone; the others see it in the parent website's bell">With the app: {due.filter(r => r.hasApp).length} of {due.length}</span>
        </div>
        <button onClick={trigger} disabled={sending || !rows || reach === 0}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed">
          <Send className="w-4 h-4" />{sending ? "Sending…" : `Trigger Reminder (${reach} parent${reach === 1 ? "" : "s"})`}
        </button>
      </div>

      {done && <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3"><CheckCircle className="w-4 h-4" /><span className="flex-1">{done}</span><button onClick={() => setDone("")} aria-label="Close"><X className="w-3.5 h-3.5" /></button></p>}
      {error && <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3"><AlertCircle className="w-4 h-4" />{error}</p>}
      {lastSent && <p className="text-xs text-gray-500">Last sent: {new Date(lastSent.sent_at).toLocaleString("en-IN")} by {lastSent.sent_by} · {lastSent.class_id ? `${classList.find(c => c.id === lastSent.class_id)?.name ?? lastSent.class_id}${lastSent.section ? ` ${lastSent.section}` : ""}` : "All classes"} · {lastSent.sent_count} student{lastSent.sent_count === 1 ? "" : "s"}</p>}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {rows === null ? <p className="text-center text-sm text-gray-400 py-10">Loading pending fees…</p> : rows.length === 0 ? <p className="text-center text-sm text-gray-400 py-10">No students in {scopeLabel}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead><tr className="bg-gray-50 text-xs text-gray-500 uppercase">
                <th className="text-left px-4 py-2.5 font-semibold">Student</th>
                <th className="text-left px-3 py-2.5 font-semibold">Class</th>
                <th className="text-left px-3 py-2.5 font-semibold">Section</th>
                <th className="text-right px-3 py-2.5 font-semibold">Total Fee</th>
                <th className="text-right px-3 py-2.5 font-semibold">Paid</th>
                <th className="text-right px-4 py-2.5 font-semibold">Pending</th>
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} className={`border-t border-gray-50 ${r.pending > 0 ? "" : "text-gray-400"}`}>
                    <td className="px-4 py-2"><p className={`font-semibold ${r.pending > 0 ? "text-gray-800" : ""}`}>{r.name}</p><p className="text-xs text-gray-400">{r.studentId}</p></td>
                    <td className="px-3 py-2">{r.className}</td>
                    <td className="px-3 py-2">{r.section}</td>
                    <td className="px-3 py-2 text-right">{inr(r.totalFee)}</td>
                    <td className="px-3 py-2 text-right">{inr(r.paid)}</td>
                    <td className="px-4 py-2 text-right">{r.pending > 0
                      ? <span className="font-black text-rose-600">{inr(r.pending)}{!r.hasParentPhone && <span className="block text-xs font-semibold text-amber-600">No parent phone</span>}</span>
                      : <span className="text-xs font-semibold text-emerald-600">No dues – not notified</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
