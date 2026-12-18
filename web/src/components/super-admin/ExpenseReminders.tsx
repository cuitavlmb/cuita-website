"use client";
import { formatTime12 } from "@/lib/time12";
import { schoolDate } from "@/config/school.config";
import { TimeInput12 } from "@/components/shared/TimeInput12";
import { useCallback, useEffect, useState } from "react";
import { BellPlus, Check, Trash2, AlertCircle, CheckCircle } from "lucide-react";
import { useConfirm } from "@/context/ConfirmContext";

interface Reminder { id: number; remind_date: string; amount: number; description: string; days_before: number; remind_time: string; status: "Active" | "Paid"; created_by: string }

export const REMINDER_PAID_WARNING = "Please make sure you added this in expenditure and mark it as paid.";

const today = () => schoolDate();
const timeLabel = (hhmm: string) => formatTime12(hhmm);

// Expenditure → Expense Reminder (super admin and accountant).
export function ExpenseReminders() {
  const confirm = useConfirm();
  const [list, setList] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ remindDate: today(), amount: "", description: "", daysBefore: "3", remindTime: "" });
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/super-admin/expense-reminders", { cache: "no-store" });
      const d = await r.json();
      setList(d.reminders || []);
    } catch { /* shown as empty */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    setError(""); setOk("");
    if (!form.remindDate) return setError("Reminder date is required.");
    if (!(Number(form.amount) > 0)) return setError("Enter an amount greater than zero.");
    if (!form.description.trim()) return setError("Description is required.");
    const before = Number(form.daysBefore);
    if (form.daysBefore === "" || !Number.isInteger(before) || before < 0 || before > 365) return setError("Enter how many days before the reminder date the notifications should start (0 to 365).");
    if (!form.remindTime) return setError("Choose the daily reminder time.");
    if (!(await confirm(`Set a reminder for ₹${Number(form.amount).toLocaleString("en-IN")} — "${form.description.trim()}"?\n\nNotifications start ${before === 0 ? "on the reminder date" : `${before} day(s) before it`} and come every day at ${timeLabel(form.remindTime)} until ${form.remindDate}.`))) return;
    setBusy(true);
    try {
      const r = await fetch("/api/super-admin/expense-reminders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remindDate: form.remindDate, amount: Number(form.amount), description: form.description.trim(), daysBefore: before, remindTime: form.remindTime }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not set the reminder.");
      setOk("Reminder set.");
      setForm({ remindDate: today(), amount: "", description: "", daysBefore: "3", remindTime: "" });
      await load();
    } catch (e: any) { setError(e.message || "Could not set the reminder."); } finally { setBusy(false); }
  };

  const markPaid = async (r: Reminder) => {
    if (!(await confirm(`${REMINDER_PAID_WARNING}\n\nMark "${r.description}" as paid?`, { confirmLabel: "Mark as Paid" }))) return;
    const res = await fetch(`/api/super-admin/expense-reminders/${r.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ markPaid: true }) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || "Could not update the reminder."); return; }
    await load();
  };
  const remove = async (r: Reminder) => {
    if (!(await confirm(`Delete the reminder "${r.description}"?`, { danger: true, confirmLabel: "Delete" }))) return;
    const res = await fetch(`/api/super-admin/expense-reminders/${r.id}`, { method: "DELETE" });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || "Could not delete the reminder."); return; }
    await load();
  };

  const input = "w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white";
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2"><BellPlus className="w-4 h-4 text-amber-500" /> Expense Reminder</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Reminder Date *</label><input type="date" min={today()} value={form.remindDate} onChange={e => setForm(f => ({ ...f, remindDate: e.target.value }))} className={input} /></div>
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Amount (₹) *</label><input inputMode="numeric" placeholder="10,000" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value.replace(/[^0-9]/g, "").slice(0, 9) }))} className={input} /></div>
          <div className="sm:col-span-2"><label className="block text-xs font-medium text-gray-500 mb-1">Description *</label><input maxLength={500} placeholder="Enter description..." value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className={input} /></div>
          <div><label className="block text-xs font-medium text-gray-500 mb-1">No. of days before the notification trigger from *</label><input inputMode="numeric" placeholder="3" value={form.daysBefore} onChange={e => setForm(f => ({ ...f, daysBefore: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) }))} className={input} /><p className="text-[11px] text-gray-400 mt-1">Notifications start this many days before the Reminder Date and come daily until that date (0 = only on the date).</p></div>
          <div><label className="block text-xs font-medium text-gray-500 mb-1">Reminder Time Daily *</label><TimeInput12 label="Reminder time" value={form.remindTime} onChange={v => setForm(f => ({ ...f, remindTime: v }))} /></div>
        </div>
        {error && <p className="mt-3 flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"><AlertCircle className="w-4 h-4" />{error}</p>}
        {ok && <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"><CheckCircle className="w-4 h-4" />{ok}</p>}
        <div className="mt-4 flex justify-end"><button onClick={submit} disabled={busy} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg text-sm font-semibold disabled:opacity-60">{busy ? "Saving…" : "Submit"}</button></div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50 text-sm font-bold text-gray-700">Reminders ({list.length})</div>
        {loading ? <p className="text-center text-sm text-gray-400 py-8">Loading…</p> : list.length === 0 ? <p className="text-center text-sm text-gray-400 py-8">No reminders yet</p> : (
          <div className="divide-y divide-gray-50">
            {list.map(r => (
              <div key={r.id} className="px-5 py-3 flex items-center gap-3 flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  <p className="text-sm font-semibold text-gray-800">{r.description}</p>
                  <p className="text-xs text-gray-500">₹{Number(r.amount).toLocaleString("en-IN")} · due {r.remind_date} · alerts {r.days_before === 0 ? "on the date" : `${r.days_before} day(s) before`}, daily at {timeLabel(r.remind_time)}</p>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${r.status === "Active" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>{r.status}</span>
                {r.status === "Active" && <button onClick={() => markPaid(r)} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"><Check className="w-3.5 h-3.5" /> Mark as Paid</button>}
                <button onClick={() => remove(r)} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-xs font-semibold"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
