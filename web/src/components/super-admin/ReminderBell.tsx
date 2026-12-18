"use client";
import { useCallback, useEffect, useState } from "react";
import { Bell, X } from "lucide-react";

interface Notice { id: number; reminder_id: number | null; fire_date: string; title: string; body: string; is_read: number; created_at: string; type?: string | null }

// The bell in the header of the super admin, the accountant and the teacher: the notifications meant for whoever is logged in
// (checked every minute). An expense reminder also shows as a banner at the top of the page until it is closed (not for teachers).
export function ReminderBell({ teacher = false }: { teacher?: boolean } = {}) {
  const [items, setItems] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState<{ id: number; title: string; body: string }[]>([]);
  const [dismissed, setDismissed] = useState<number[]>([]);   // in memory only: a reload or re-login shows them again

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/staff-notifications", { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        setItems(d.notifications || []);
        setUnread(d.unread || 0);
      }
      if (!teacher) {
        const dr = await fetch("/api/super-admin/expense-reminders/due", { cache: "no-store" });
        if (dr.ok) setDue((await dr.json()).reminders || []);
      }
    } catch { /* offline: keep what is shown */ }
  }, [teacher]);

  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      try { await fetch("/api/staff-notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ markRead: true }) }); } catch { /* ignore */ }
      setUnread(0);
    }
  };

  return (
    <div className="relative">
      <button aria-label="Notifications" onClick={toggle} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 relative">
        <Bell className="w-5 h-5" />
        {unread > 0 && <span data-testid="reminder-unread" className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl shadow-xl border border-gray-200 z-50">
          <div className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between"><span className="text-sm font-bold text-gray-800">Notifications</span><button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button></div>
          <div className="max-h-80 overflow-y-auto divide-y divide-gray-50">
            {items.length === 0 && <p className="text-center text-sm text-gray-400 py-8">No notifications yet</p>}
            {items.map(n => (
              <div key={n.id} className="px-4 py-2.5">
                {n.type && n.type !== "reminder" && <p className={`text-sm ${n.is_read ? "text-gray-700" : "font-bold text-gray-900"}`}>{n.title}</p>}
                <p className={`text-sm ${n.is_read ? "text-gray-600" : "font-semibold text-gray-800"}`}>{n.body}</p>
                <p className="text-xs text-gray-400 mt-0.5">{n.fire_date}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {due.filter(d => !dismissed.includes(d.id)).length > 0 && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] max-w-md w-[92vw] flex flex-col gap-2">
          {due.filter(d => !dismissed.includes(d.id)).map(d => (
            <div key={d.id} role="alert" className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl shadow-lg px-4 py-3 flex items-start gap-3">
              <Bell className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <div className="flex-1 text-sm"><p className="font-bold">{d.title}</p><p>{d.body}</p></div>
              <button onClick={() => setDismissed(s => [...s, d.id])} aria-label="Close" className="text-amber-700 hover:text-amber-900"><X className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
