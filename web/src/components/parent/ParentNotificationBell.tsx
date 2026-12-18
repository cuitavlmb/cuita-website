"use client";
import { useCallback, useEffect, useState } from "react";
import { Bell, X } from "lucide-react";

interface Notice { id: number; type: string; title: string; body: string; createdAt: string; read: boolean }

// The bell in the parent website's header: the same notifications as the parent app (fee reminders, events, marks ...),
// checked every minute. Opening it marks them read.
export function ParentNotificationBell() {
  const [items, setItems] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/parent/notifications", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      setItems(d.notifications || []);
      setUnread(d.unread || 0);
    } catch { /* offline: keep what is shown */ }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (!next) return;
    // mark read first, then reload: a reload running at the same time could bring the old unread count back
    if (unread > 0) {
      setUnread(0);
      try { await fetch("/api/parent/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ markRead: true }) }); } catch { /* ignore */ }
    }
    await load();
  };

  const when = (s: string) => { const d = new Date(String(s).replace(" ", "T") + (String(s).includes("Z") ? "" : "Z")); return isNaN(d.getTime()) ? s : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }); };

  return (
    <div className="relative">
      <button aria-label="Notifications" onClick={toggle} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 relative">
        <Bell className="w-5 h-5" />
        {unread > 0 && <span data-testid="parent-unread" className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl shadow-xl border border-gray-200 z-50">
          <div className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between"><span className="text-sm font-bold text-gray-800">Notifications</span><button onClick={() => setOpen(false)} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button></div>
          <div className="max-h-96 overflow-y-auto divide-y divide-gray-50">
            {items.length === 0 && <p className="text-center text-sm text-gray-400 py-8">No notifications yet</p>}
            {items.map(n => (
              <div key={n.id} className="px-4 py-2.5">
                <p className={`text-sm ${n.read ? "text-gray-700" : "font-bold text-gray-900"}`}>{n.title}</p>
                <p className={`text-sm ${n.read ? "text-gray-600" : "font-semibold text-gray-800"}`}>{n.body}</p>
                <p className="text-xs text-gray-400 mt-0.5">{when(n.createdAt)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
