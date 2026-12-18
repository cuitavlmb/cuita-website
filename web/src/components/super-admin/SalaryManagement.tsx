"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Wallet, Check, AlertCircle, X, Download } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { downloadCSV } from "@/components/super-admin/FinanceManagement";

interface Row {
  personType: "teacher" | "staff"; personId: number; code: string; name: string; role: string;
  present: number; absent: number; fullAbsent?: number; halfAbsent?: number; paidLeave: number; cutoff: number; actual: number; payable: number;
  calculatedPayable: number; daysInMonth: number; status: "Pending" | "Paid"; paymentMode: string | null; paidAt: string | null;
}

const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN")}`;

// Salary (super admin only): last month's salary of every teacher and staff member, worked out by the server from the saved
// attendance (1 paid leave a month; Absent = FA + HA ÷ 2; Payable = Actual − (Actual ÷ days in month) × (Absent − 1)). "Make a Payment" records the
// amount in the expenditure and locks the row as Paid.
export function SalaryManagement() {
  const { expensePaymentModes, refreshAll } = useSchoolData();
  const [rows, setRows] = useState<Row[]>([]);
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [search, setSearch] = useState("");
  const [paying, setPaying] = useState<Row | null>(null);
  const [mode, setMode] = useState("Cash");
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState("");
  const [editing, setEditing] = useState(false);     // the popup's "Edit amount" option
  const [amountInput, setAmountInput] = useState("");

  const modes: string[] = useMemo(() => (expensePaymentModes && expensePaymentModes.length ? expensePaymentModes : ["Cash"]), [expensePaymentModes]);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/super-admin/salary", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load the salary table");
      setRows(d.rows || []); setLabel(d.label || ""); setDays(d.daysInMonth || 0); setError("");
    } catch (e: any) { setError(e.message || "Could not load the salary table"); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => !q || r.name.toLowerCase().includes(q) || r.role.toLowerCase().includes(q) || (r.code || "").toLowerCase().includes(q));
  }, [rows, search]);
  const totalPayable = shown.reduce((a, r) => a + r.payable, 0);
  const totalPaid = shown.filter(r => r.status === "Paid").reduce((a, r) => a + r.payable, 0);

  const open = (r: Row) => { setPaying(r); setPayError(""); setEditing(false); setAmountInput(String(r.payable)); setMode(modes.includes("Cash") ? "Cash" : modes[0]); };
  // what will be paid: the calculated amount, or the edited one
  const payAmount = paying ? (editing ? Number(amountInput) : paying.payable) : 0;
  const pay = async () => {
    if (!paying) return;
    if (editing && !(Number.isFinite(payAmount) && payAmount > 0)) { setPayError("Enter an amount greater than zero."); return; }
    setBusy(true); setPayError("");
    try {
      const r = await fetch("/api/super-admin/salary/pay", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personType: paying.personType, personId: paying.personId, paymentMode: mode, ...(editing && payAmount !== paying.payable ? { amount: payAmount } : {}) }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Payment failed");
      setToast({ ok: true, text: `${inr(d.payable)} paid to ${paying.name} and added to the expenditure` });
      setPaying(null);
      await load();
      refreshAll();   // the Finance totals pick up the new expenditure now
      setTimeout(() => setToast(null), 4500);
    } catch (e: any) { setPayError(e.message || "Payment failed"); } finally { setBusy(false); }
  };

  const exportCsv = () => downloadCSV(`salary-${label.replace(/\s+/g, "-")}.csv`,
    ["Name", "Role", "Present", "Full Day Absent (FA)", "Half Day Absent (HA)", "Absent Days", "Paid Leaves", "Cut-off", "Actual", "Payable", "Status"],
    shown.map(r => [r.name, r.role, r.present, r.fullAbsent ?? "", r.halfAbsent ?? "", r.absent, r.paidLeave, r.cutoff, r.actual, r.payable, r.status]));

  return (
    <div className="space-y-4">
      {toast && <div className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm font-semibold border ${toast.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-800"}`}><Check className="w-4 h-4" />{toast.text}</div>}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex items-center gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h2 className="text-lg font-black text-gray-800 flex items-center gap-2"><Wallet className="w-5 h-5 text-green-600" /> Salary — {label || "…"}</h2>
          <p className="text-xs text-gray-400">Last month only ({days} days). 1 paid leave per person; a half day absent (HA) counts as half a day. Each extra absent day or half day is deducted. Days nobody marked count as present.</p>
        </div>
        <div className="relative"><Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or role…" className="pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400" /></div>
        <button onClick={exportCsv} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-xs font-semibold"><Download className="w-3.5 h-3.5" /> CSV</button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[["Total payable", totalPayable, "text-gray-800"], ["Paid", totalPaid, "text-emerald-600"], ["Pending", totalPayable - totalPaid, "text-amber-600"]].map(([l, v, c]) => (
          <div key={l as string} className="bg-white rounded-xl border border-gray-100 shadow-sm p-3"><p className="text-xs text-gray-400">{l as string}</p><p className={`text-lg font-black ${c}`}>{inr(v as number)}</p></div>
        ))}
      </div>

      {error && <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"><AlertCircle className="w-4 h-4" />{error}</p>}

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm min-w-[860px]">
          <thead><tr className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500">
            {["Name", "Role", "Present", "Absent", "Paid Leaves", "Cut-off", "Actual", "Payable Salary", "Status", "Action"].map(h => <th key={h} className="text-left px-3 py-2.5 font-semibold">{h}</th>)}
          </tr></thead>
          <tbody>
            {loading && <tr><td colSpan={10} className="text-center text-gray-400 py-8">Loading…</td></tr>}
            {!loading && shown.length === 0 && <tr><td colSpan={10} className="text-center text-gray-400 py-8">No teachers or staff found</td></tr>}
            {shown.map(r => (
              <tr key={`${r.personType}-${r.personId}`} className="border-b border-gray-50 hover:bg-gray-50">
                <td className="px-3 py-2"><p className="font-semibold text-gray-800">{r.name}</p><p className="text-xs text-gray-400">{r.code}</p></td>
                <td className="px-3 py-2 text-gray-600">{r.role}</td>
                <td className="px-3 py-2 font-semibold text-emerald-600">{r.present}</td>
                <td className="px-3 py-2 font-semibold text-red-600">{r.absent}
                  {/* the FA / HA split, when it matches the figure used (a paid month keeps the figure that was paid) */}
                  {(r.halfAbsent ?? 0) > 0 && (r.fullAbsent ?? 0) + (r.halfAbsent ?? 0) / 2 === r.absent && <span className="block text-xs font-normal text-gray-400">{r.fullAbsent} FA + {r.halfAbsent} HA</span>}</td>
                <td className="px-3 py-2">{r.paidLeave}</td>
                <td className="px-3 py-2">{r.cutoff}</td>
                <td className="px-3 py-2">{inr(r.actual)}</td>
                <td className="px-3 py-2 font-bold text-gray-800">{inr(r.payable)}{r.status === "Paid" && r.calculatedPayable !== r.payable && <span className="block text-[10px] font-normal text-amber-600" title="The amount was edited when it was paid">edited from {inr(r.calculatedPayable)}</span>}</td>
                <td className="px-3 py-2"><span className={`font-semibold ${r.status === "Paid" ? "text-emerald-600" : "text-amber-600"}`}>{r.status}</span></td>
                <td className="px-3 py-2">
                  <button onClick={() => open(r)} disabled={r.status === "Paid" || r.payable <= 0}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed">
                    {r.status === "Paid" ? `Paid${r.paymentMode ? ` · ${r.paymentMode}` : ""}` : "Make a Payment"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {paying && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-label="Make a Payment">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-5">
            <div className="flex items-center justify-between mb-3"><h3 className="font-black text-gray-800">Make a Payment</h3><button onClick={() => setPaying(null)} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button></div>
            <p className="text-sm text-gray-600">Pay <b>{inr(payAmount || 0)}</b> to <b>{paying.name}</b> ({paying.role}) for {label}? It will be added to the expenditure.</p>
            <div className="mt-3">
              {!editing ? (
                <button type="button" onClick={() => setEditing(true)} className="text-xs font-semibold text-blue-600 hover:text-blue-800 underline">Edit amount</button>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Salary amount to pay (₹) — calculated {inr(paying.payable)}</label>
                  <input aria-label="Salary amount" inputMode="numeric" value={amountInput} onChange={e => setAmountInput(e.target.value.replace(/[^0-9]/g, "").slice(0, 8))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
                  <button type="button" onClick={() => { setEditing(false); setAmountInput(String(paying.payable)); setPayError(""); }} className="mt-1 text-xs font-semibold text-gray-500 hover:text-gray-700 underline">Use the calculated amount</button>
                </div>
              )}
            </div>
            <label className="block text-xs font-medium text-gray-500 mt-4 mb-1">Payment mode</label>
            <select value={mode} onChange={e => setMode(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white">{modes.map((m: string) => <option key={m} value={m}>{m}</option>)}</select>
            {payError && <p className="mt-3 flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"><AlertCircle className="w-4 h-4" />{payError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setPaying(null)} className="px-4 py-2 rounded-lg text-sm font-semibold bg-gray-100 text-gray-600 hover:bg-gray-200">Cancel</button>
              <button onClick={pay} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60">{busy ? "Paying…" : `Pay ${inr(payAmount || 0)}`}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
