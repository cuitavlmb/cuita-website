"use client";
import { useEffect, useState } from "react";
import { KeyRound, UserRound, Eye, EyeOff, CheckCircle2, AlertCircle } from "lucide-react";
import { useConfirm } from "@/context/ConfirmContext";
import { useSchoolData } from "@/context/SuperAdminDataContext";

// "Change Username/Password" for one's own login: the super admin (AccountSettings) and the content manager
// (AccountSettingsForm with apiBase="/api/content/account"). The server takes the account from the login cookie.
type Tab = "username" | "password";

const INPUT = "w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100";

function PasswordBox({ id, value, onChange, placeholder }: { id: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? "text" : "password"} value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} name={`account-${id}`} autoComplete="new-password" data-lpignore="true" data-1p-ignore="true" maxLength={100} className={INPUT + " pr-12"} />
      <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

/** The super admin's screen: also reloads the app data after a rename (old records then show the new name). */
export function AccountSettings({ onRenamed }: { onRenamed: (name: string) => void }) {
  const { refreshAll, currentUser } = useSchoolData();
  return (
    <AccountSettingsForm apiBase="/api/super-admin/account" accountLabel="super admin" fallbackName={currentUser.name}
      onRenamed={name => {
        try { localStorage.setItem("superAdminLoggedIn", "true"); } catch { /* ignore */ }
        onRenamed(name);
        refreshAll();
      }} />
  );
}

export function AccountSettingsForm({ apiBase, accountLabel, fallbackName = "", onRenamed }: {
  apiBase: string; accountLabel: string; fallbackName?: string; onRenamed?: (name: string) => void;
}) {
  const confirm = useConfirm();
  const currentUser = { name: fallbackName };
  const [tab, setTab] = useState<Tab>("username");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // the name used to log in (shown and compared; the app shows "Super Admin" until a username has been set)
  const [loginName, setLoginName] = useState("");
  useEffect(() => {
    fetch(apiBase, { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(d => { if (d?.username) setLoginName(d.username); }).catch(() => {});
  }, [apiBase]);

  const [newUsername, setNewUsername] = useState("");
  useEffect(() => {
    const wipe = () => {
      const typing = document.activeElement as HTMLElement | null;
      if (typing && ["acc-new-username", "acc-un-password", "acc-cur-password", "acc-new-password"].includes(typing.id)) return;
      setNewUsername(""); setUnPassword(""); setCurPassword(""); setNewPassword("");
    };
    const t1 = setTimeout(wipe, 300), t2 = setTimeout(wipe, 1200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const [unPassword, setUnPassword] = useState("");
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const switchTab = (t: Tab) => { setTab(t); setMsg(null); };
  const fail = (text: string) => setMsg({ ok: false, text });

  const submitUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const name = newUsername.trim();
    if (!name) return fail("Enter the new username.");
    if (name.length > 20) return fail("The username can have at most 20 characters.");
    if (name.length < 3) return fail("The username needs at least 3 characters.");
    if (!/^[\p{L}\p{M}\p{N}._-]+$/u.test(name)) return fail("Use only letters, numbers, dot, underscore or hyphen (no spaces).");
    if (!unPassword) return fail("Enter your current password.");
    if (name.toLowerCase() === (loginName || currentUser.name).toLowerCase()) return fail("The new username must be different from the current one.");
    if (!(await confirm(`Change the ${accountLabel} username to "${name}"? You will keep working with the new name.`))) return;
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/username`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newUsername: name, currentPassword: unPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { fail(data.error || "Could not change the username."); return; }
      setNewUsername(""); setUnPassword(""); setLoginName(data.username);
      setMsg({ ok: true, text: `Username changed. You are now "${data.username}" everywhere in the app.` });
      onRenamed?.(data.username);
    } catch {
      fail("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!curPassword) return fail("Enter your current password.");
    if (!newPassword) return fail("Enter the new password.");
    if (newPassword.length < 8) return fail("The new password needs at least 8 characters.");
    if (newPassword === curPassword) return fail("The new password must be different from the current one.");
    if (!(await confirm(`Change the ${accountLabel} password?`))) return;
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/password`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { fail(data.error || "Could not change the password."); return; }
      setCurPassword(""); setNewPassword("");
      setMsg({ ok: true, text: "Password changed. Use the new password the next time you log in." });
    } catch {
      fail("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const tabBtn = (t: Tab, label: string, Icon: React.ElementType) => (
    <button type="button" onClick={() => switchTab(t)}
      className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${tab === t ? "bg-[#0f1e3d] text-white" : "text-gray-500 hover:bg-gray-50"}`}>
      <Icon className="w-4 h-4" /> {label}
    </button>
  );

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h2 className="text-xl font-black text-gray-800 flex items-center gap-2"><KeyRound className="w-5 h-5 text-rose-500" /> Change Username / Password</h2>
        <p className="text-sm text-gray-500 mt-1">These are your own login details. Your current password is needed for both.</p>
      </div>

      <div className="flex gap-2 bg-white rounded-xl border border-gray-100 shadow-sm p-1.5 w-fit">
        {tabBtn("username", "Change Username", UserRound)}
        {tabBtn("password", "Change Password", KeyRound)}
      </div>

      {msg && (
        <div role="status" className={`flex items-start gap-2 text-sm px-4 py-3 rounded-xl border ${msg.ok ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700"}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {tab === "username" ? (
        <form onSubmit={submitUsername} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <p className="text-sm text-gray-500">Current username: <span className="font-bold text-gray-800">{loginName || currentUser.name}</span></p>
          <div>
            <label htmlFor="acc-new-username" className="block text-sm font-semibold text-gray-700 mb-1.5">Enter New Username</label>
            <input id="acc-new-username" type="text" value={newUsername} onChange={e => setNewUsername(e.target.value.replace(/[^\p{L}\p{M}\p{N}._-]/gu, "").slice(0, 20))}
              placeholder="New username (max 20 characters)" name="account-new-username" autoComplete="off" data-lpignore="true" data-1p-ignore="true" maxLength={20} className={INPUT} />
            <p className="text-xs text-gray-400 mt-1 text-right">{newUsername.length}/20</p>
          </div>
          <div>
            <label htmlFor="acc-un-password" className="block text-sm font-semibold text-gray-700 mb-1.5">Enter Current Password</label>
            <PasswordBox id="acc-un-password" value={unPassword} onChange={setUnPassword} placeholder="Current password" />
          </div>
          <button type="submit" disabled={busy}
            className="w-full bg-gradient-to-r from-rose-600 to-red-600 text-white font-bold py-3 rounded-xl text-sm disabled:opacity-60">
            {busy ? "Saving…" : "Submit"}
          </button>
        </form>
      ) : (
        <form onSubmit={submitPassword} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-4">
          <div>
            <label htmlFor="acc-cur-password" className="block text-sm font-semibold text-gray-700 mb-1.5">Enter Current Password</label>
            <PasswordBox id="acc-cur-password" value={curPassword} onChange={setCurPassword} placeholder="Current password" />
          </div>
          <div>
            <label htmlFor="acc-new-password" className="block text-sm font-semibold text-gray-700 mb-1.5">Enter New Password</label>
            <PasswordBox id="acc-new-password" value={newPassword} onChange={setNewPassword} placeholder="New password (at least 8 characters)" />
          </div>
          <button type="submit" disabled={busy}
            className="w-full bg-gradient-to-r from-rose-600 to-red-600 text-white font-bold py-3 rounded-xl text-sm disabled:opacity-60">
            {busy ? "Saving…" : "Submit"}
          </button>
        </form>
      )}
    </div>
  );
}
