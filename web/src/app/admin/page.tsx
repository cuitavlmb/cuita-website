"use client";
import { useCallback, useEffect, useState } from "react";

// Admin panel (web only, never linked from the app): ads, users, posts, reports, items, prices, broadcast messages.

type Tab = "dash" | "ads" | "users" | "posts" | "reports" | "items" | "prices" | "notify";

async function api(path: string, opts: RequestInit & { json?: unknown } = {}) {
  const { json, ...rest } = opts;
  const res = await fetch(path, { ...rest, headers: json !== undefined ? { "content-type": "application/json" } : undefined, body: json !== undefined ? JSON.stringify(json) : rest.body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Error ${res.status}`), { status: res.status });
  return data;
}

async function uploadFile(file: File): Promise<{ id: number; url: string; kind: string }> {
  const fd = new FormData();
  fd.append("file", file);
  return api("/api/admin/uploads", { method: "POST", body: fd });
}

export default function AdminPage() {
  const [state, setState] = useState<"loading" | "login" | "in">("loading");
  const [tab, setTab] = useState<Tab>("dash");
  const [stats, setStats] = useState<any>(null);

  const loadStats = useCallback(() => api("/api/admin/stats").then(s => { setStats(s); setState("in"); }).catch(e => setState(e.status === 401 ? "login" : "in")), []);
  useEffect(() => { loadStats(); }, [loadStats]);

  if (state === "loading") return <div className="adm">Loading…</div>;
  if (state === "login") return <Login onDone={loadStats} />;

  const tabs: [Tab, string][] = [["dash", "Dashboard"], ["ads", "Ads"], ["users", "Users"], ["posts", "Posts"], ["reports", `Reports${stats?.openReports ? ` (${stats.openReports})` : ""}`], ["items", "Items"], ["prices", "Mandi prices"], ["notify", "Send message"]];
  return (
    <div className="adm">
      <header>
        <h1><img src="/logo.png" alt="" width={34} height={34} style={{ verticalAlign: "middle", borderRadius: 8, marginRight: 8 }} />Namma Raithara Marukatte · Admin</h1>
        <span className="muted">{stats?.admin}</span>
        <button className="btn ghost" onClick={() => api("/api/admin/logout", { method: "POST" }).then(() => setState("login"))}>Log out</button>
      </header>
      <nav className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); if (k === "dash") loadStats(); }}>{l}</button>)}</nav>
      {tab === "dash" && <Dashboard s={stats} />}
      {tab === "ads" && <Ads />}
      {tab === "users" && <Users />}
      {tab === "posts" && <Posts />}
      {tab === "reports" && <Reports />}
      {tab === "items" && <Items />}
      {tab === "prices" && <Prices />}
      {tab === "notify" && <Notify />}
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [u, setU] = useState(""), [p, setP] = useState(""), [e, setE] = useState("");
  return (
    <form className="card login" onSubmit={ev => { ev.preventDefault(); setE(""); api("/api/admin/login", { method: "POST", json: { username: u, password: p } }).then(onDone).catch(x => setE(x.message)); }}>
      <h2>Admin login</h2>
      <input placeholder="Username" value={u} onChange={x => setU(x.target.value)} autoFocus />
      <input placeholder="Password" type="password" value={p} onChange={x => setP(x.target.value)} />
      {e && <div className="err">{e}</div>}
      <button className="btn">Log in</button>
    </form>
  );
}

function Dashboard({ s }: { s: any }) {
  if (!s) return null;
  const tiles: [string, number][] = [["Farmers", s.farmers], ["Buyers", s.buyers], ["Active posts", s.activePosts], ["Sold", s.soldPosts], ["Chats", s.chats], ["Open reports", s.openReports], ["Active ads", s.activeAds]];
  return (
    <>
      <div className="grid">{tiles.map(([l, n]) => <div className="card stat" key={l}><b>{n}</b><span>{l}</span></div>)}</div>
      <div className="card">Last price sync: {s.lastSync ? `${s.lastSync.started_at} — ${s.lastSync.ok ? "OK" : "FAILED"} — ${s.lastSync.message ?? ""}` : "never"}</div>
    </>
  );
}

const DISTRICT_HINT = "District key, e.g. mysuru (empty = all)";

function Ads() {
  const empty = { title: "", body: "", link: "", phone: "", district: "", audience: "all", startsOn: "", endsOn: "", uploadId: null as number | null, preview: "" };
  const [ads, setAds] = useState<any[]>([]), [f, setF] = useState(empty), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const load = () => api("/api/admin/ads").then(d => setAds(d.ads));
  useEffect(() => { load(); }, []);
  const save = async () => {
    setMsg(""); setBusy(true);
    try { await api("/api/admin/ads", { method: "POST", json: { ...f, district: f.district || null } }); setF(empty); setMsg("Ad added."); load(); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="card">
        <h3>New ad</h3>
        <div className="row"><label>Title<input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
          <label>Link (optional)<input value={f.link} onChange={e => setF({ ...f, link: e.target.value })} placeholder="https://" /></label>
          <label>Phone (optional)<input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label></div>
        <div className="row"><label style={{ flex: 1 }}>Text<textarea value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></label></div>
        <div className="row">
          <label>Show to<select value={f.audience} onChange={e => setF({ ...f, audience: e.target.value })}><option value="all">Everyone</option><option value="farmer">Farmers</option><option value="buyer">Buyers</option></select></label>
          <label>District<input value={f.district} onChange={e => setF({ ...f, district: e.target.value })} placeholder={DISTRICT_HINT} /></label>
          <label>From<input type="date" value={f.startsOn} onChange={e => setF({ ...f, startsOn: e.target.value })} /></label>
          <label>Until<input type="date" value={f.endsOn} onChange={e => setF({ ...f, endsOn: e.target.value })} /></label>
          <label>Photo / video<input type="file" accept="image/*,video/mp4" onChange={async e => {
            const file = e.target.files?.[0]; if (!file) return;
            try { setBusy(true); const u = await uploadFile(file); setF(x => ({ ...x, uploadId: u.id, preview: u.url })); } catch (er: any) { setMsg(er.message); } finally { setBusy(false); }
          }} /></label>
          {f.preview && <img className="thumb" src={f.preview} alt="" />}
        </div>
        {msg && <div className={msg === "Ad added." ? "ok" : "err"}>{msg}</div>}
        <button className="btn" disabled={busy || !f.title} onClick={save}>Add ad</button>
      </div>
      <div className="card"><table><thead><tr><th></th><th>Title</th><th>To</th><th>Dates</th><th>Status</th><th></th></tr></thead><tbody>
        {ads.map(a => <tr key={a.id}>
          <td>{a.media && (a.media.kind === "image" ? <img className="thumb" src={a.media.url} alt="" /> : "🎬")}</td>
          <td><b>{a.title}</b><div className="muted">{a.body}</div></td>
          <td>{a.audience}{a.district ? ` · ${a.district}` : ""}</td>
          <td>{a.startsOn || "—"} → {a.endsOn || "—"}</td>
          <td><span className={`pill ${a.active ? "green" : ""}`}>{a.active ? "Showing" : "Hidden"}</span></td>
          <td><button className="btn ghost" onClick={() => api(`/api/admin/ads/${a.id}`, { method: "PATCH", json: { active: !a.active } }).then(load)}>{a.active ? "Hide" : "Show"}</button>{" "}
            <button className="btn danger" onClick={() => confirm("Delete this ad?") && api(`/api/admin/ads/${a.id}`, { method: "DELETE" }).then(load)}>Delete</button></td>
        </tr>)}
      </tbody></table>{!ads.length && <p className="muted">No ads yet.</p>}</div>
    </>
  );
}

function Users() {
  const [q, setQ] = useState(""), [role, setRole] = useState(""), [users, setUsers] = useState<any[]>([]);
  const load = useCallback(() => api(`/api/admin/users?q=${encodeURIComponent(q)}${role ? `&role=${role}` : ""}`).then(d => setUsers(d.users)), [q, role]);
  useEffect(() => { load(); }, [load]);
  const patch = (id: number, json: any) => api(`/api/admin/users/${id}`, { method: "PATCH", json }).then(load);
  return (
    <div className="card">
      <div className="row"><input placeholder="Search name, phone, email, village" value={q} onChange={e => setQ(e.target.value)} />
        <select value={role} onChange={e => setRole(e.target.value)}><option value="">All</option><option value="farmer">Farmers</option><option value="buyer">Buyers</option></select></div>
      <table><thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Email</th><th>Login</th><th>Place</th><th>Posts</th><th>Reports</th><th></th></tr></thead><tbody>
        {users.map(u => <tr key={u.id}>
          <td>{u.name} {u.verified ? <span className="pill green">✓ verified</span> : null} {u.blocked ? <span className="pill red">blocked</span> : null}<div className="muted">joined {u.created_at.slice(0, 10)}</div></td>
          <td>{u.role}</td><td>{u.phone || <span className="pill red">no phone yet</span>}</td>
          <td>{u.email ? <a href={`mailto:${u.email}`}>{u.email}</a> : "—"}</td>
          <td>{[u.google_linked ? "Google" : null, u.has_password ? "Phone + password" : null].filter(Boolean).join(" · ") || "—"}</td>
          <td>{[u.village, u.taluk, u.district].filter(Boolean).join(", ")}</td>
          <td>{u.active_posts}</td><td>{u.reports}</td>
          <td><button className="btn ghost" onClick={() => patch(u.id, { verified: !u.verified })}>{u.verified ? "Unverify" : "Verify"}</button>{" "}
            <button className={`btn ${u.blocked ? "ghost" : "danger"}`} onClick={() => (u.blocked || confirm(`Block ${u.name}? They will be logged out.`)) && patch(u.id, { blocked: !u.blocked })}>{u.blocked ? "Unblock" : "Block"}</button></td>
        </tr>)}
      </tbody></table>
    </div>
  );
}

function Posts() {
  const [q, setQ] = useState(""), [status, setStatus] = useState("active"), [posts, setPosts] = useState<any[]>([]);
  const load = useCallback(() => api(`/api/admin/posts?q=${encodeURIComponent(q)}${status ? `&status=${status}` : ""}`).then(d => setPosts(d.posts)), [q, status]);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="card">
      <div className="row"><input placeholder="Search item, farmer, phone" value={q} onChange={e => setQ(e.target.value)} />
        <select value={status} onChange={e => setStatus(e.target.value)}>{["", "active", "sold", "expired", "removed", "deleted"].map(s => <option key={s} value={s}>{s || "All"}</option>)}</select></div>
      <table><thead><tr><th></th><th>Item</th><th>Qty · Price</th><th>Farmer</th><th>Stats</th><th>Status</th><th></th></tr></thead><tbody>
        {posts.map(p => <tr key={p.id}>
          <td>{p.photos[0] && <a href={p.photos[0]} target="_blank"><img className="thumb" src={p.photos[0]} alt="" /></a>}</td>
          <td>{p.item.emoji} <b>{p.item.en}</b> / {p.item.kn}<div className="muted">{p.description}</div></td>
          <td>{p.quantity} {p.unit} · ₹{p.price}/{p.unit}</td>
          <td>{p.farmer.name}<div className="muted">{p.farmerPhone} · {p.village}, {p.districtEn}</div></td>
          <td className="muted">👁 {p.views} · 📞 {p.calls}</td>
          <td><span className="pill">{p.status}</span></td>
          <td>{p.status === "removed"
            ? <button className="btn ghost" onClick={() => api(`/api/admin/posts/${p.id}`, { method: "PATCH", json: { status: "active" } }).then(load)}>Restore</button>
            : p.status !== "deleted" && <button className="btn danger" onClick={() => { const reason = prompt("Reason (sent to the farmer):", "Your post broke the rules."); if (reason !== null) api(`/api/admin/posts/${p.id}`, { method: "PATCH", json: { status: "removed", reason } }).then(load); }}>Remove</button>}</td>
        </tr>)}
      </tbody></table>
    </div>
  );
}

function Reports() {
  const [rows, setRows] = useState<any[]>([]);
  const load = () => api("/api/admin/reports").then(d => setRows(d.reports));
  useEffect(() => { load(); }, []);
  return (
    <div className="card"><table><thead><tr><th>When</th><th>By</th><th>About</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>
      {rows.map(r => <tr key={r.id}>
        <td>{r.created_at.slice(0, 16)}</td><td>{r.reporter_name}<div className="muted">{r.reporter_phone}</div></td>
        <td>{r.post_id ? <>Post #{r.post_id}: {r.item_en} by {r.post_farmer} <span className="pill">{r.post_status}</span></> : <>User: {r.user_name} <span className="muted">{r.user_phone}</span></>}</td>
        <td>{r.reason}</td><td><span className={`pill ${r.status === "open" ? "red" : ""}`}>{r.status}</span></td>
        <td><button className="btn ghost" onClick={() => api(`/api/admin/reports/${r.id}`, { method: "PATCH", json: { status: r.status === "open" ? "closed" : "open" } }).then(load)}>{r.status === "open" ? "Close" : "Reopen"}</button></td>
      </tr>)}
    </tbody></table>{!rows.length && <p className="muted">No reports.</p>}</div>
  );
}

function Items() {
  const [d, setD] = useState<{ markets: any[]; items: any[] }>({ markets: [], items: [] });
  const [n, setN] = useState({ market_id: "", name_en: "", name_kn: "", emoji: "", default_unit: "kg", agmark_names: "" }), [msg, setMsg] = useState("");
  const load = () => api("/api/admin/items").then(setD);
  useEffect(() => { load(); }, []);
  const edit = (id: number, field: string, cur: string) => { const v = prompt(`New ${field}:`, cur ?? ""); if (v !== null) api(`/api/admin/items/${id}`, { method: "PATCH", json: { [field]: v } }).then(load).catch(e => alert(e.message)); };
  return (
    <>
      <div className="card"><h3>Add item</h3>
        <div className="row">
          <select value={n.market_id} onChange={e => setN({ ...n, market_id: e.target.value })}><option value="">Market…</option>{d.markets.map(m => <option key={m.id} value={m.id}>{m.emoji} {m.name_en}</option>)}</select>
          <input placeholder="English name" value={n.name_en} onChange={e => setN({ ...n, name_en: e.target.value })} />
          <input placeholder="ಕನ್ನಡ ಹೆಸರು" value={n.name_kn} onChange={e => setN({ ...n, name_kn: e.target.value })} />
          <input placeholder="Emoji" style={{ width: 70 }} value={n.emoji} onChange={e => setN({ ...n, emoji: e.target.value })} />
          <select value={n.default_unit} onChange={e => setN({ ...n, default_unit: e.target.value })}>{["kg", "quintal", "ton", "count", "litre", "dozen", "bunch", "acre"].map(u => <option key={u}>{u}</option>)}</select>
          <input placeholder="Agmarknet names (a|b)" value={n.agmark_names} onChange={e => setN({ ...n, agmark_names: e.target.value })} />
          <button className="btn" onClick={() => api("/api/admin/items", { method: "POST", json: n }).then(() => { setMsg("Added."); load(); }).catch(e => setMsg(e.message))}>Add</button>
        </div>{msg && <div className="muted">{msg}</div>}
      </div>
      {d.markets.map(m => <div className="card" key={m.id}><h3>{m.emoji} {m.name_en} / {m.name_kn}</h3>
        <table><thead><tr><th>Item</th><th>Unit</th><th>Agmarknet names</th><th>Mandi price is per</th><th>Last price</th><th>Picture</th><th></th></tr></thead><tbody>
          {d.items.filter(i => i.market_id === m.id).map(i => <tr key={i.id} style={{ opacity: i.active ? 1 : .5 }}>
            <td>{i.emoji} <a href="#" onClick={e => { e.preventDefault(); edit(i.id, "name_en", i.name_en); }}>{i.name_en}</a> / <a href="#" onClick={e => { e.preventDefault(); edit(i.id, "name_kn", i.name_kn); }}>{i.name_kn}</a></td>
            <td>{i.default_unit}</td>
            <td><a href="#" onClick={e => { e.preventDefault(); edit(i.id, "agmark_names", i.agmark_names); }}>{i.agmark_names || "— (app prices only)"}</a></td>
            <td><select value={i.price_basis} onChange={e => api(`/api/admin/items/${i.id}`, { method: "PATCH", json: { price_basis: e.target.value } }).then(load)}>
              <option value="quintal">quintal (shows ₹/kg)</option><option value="head">animal (head)</option><option value="other">other unit</option></select></td>
            <td>{i.last_price_date || "—"}</td>
            <td>{i.image && <img className="thumb" src={`/api/files/${i.image}`} alt="" />}<input type="file" accept="image/*" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const u = await uploadFile(f); await api(`/api/admin/items/${i.id}`, { method: "PATCH", json: { uploadId: u.id } }); load(); }} /></td>
            <td><button className="btn ghost" onClick={() => api(`/api/admin/items/${i.id}`, { method: "PATCH", json: { active: !i.active } }).then(load)}>{i.active ? "Hide" : "Show"}</button></td>
          </tr>)}
        </tbody></table></div>)}
    </>
  );
}

function Prices() {
  const [d, setD] = useState<any>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const load = () => api("/api/admin/prices").then(setD);
  useEffect(() => { load(); }, []);
  if (!d) return null;
  return (
    <>
      <div className="card">
        {!d.keySet && <p className="err">DATA_GOV_API_KEY is not set on the server, so mandi prices cannot be fetched. Get a free key at data.gov.in and add it to the server environment.</p>}
        <button className="btn" disabled={busy || !d.keySet} onClick={async () => { setBusy(true); setMsg(""); try { const r = await api("/api/admin/prices", { method: "POST" }); setMsg(r.message); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); load(); } }}>{busy ? "Fetching…" : "Fetch prices now"}</button>
        {msg && <p className="muted">{msg}</p>}
        {(() => { const m = /Not matched to any item: (.*)$/.exec(d.syncs.find((x: any) => x.ok)?.message || ""); return m ? <div className="card" style={{ background: "#fff8e1" }}>
          <b>Names in the mandi data that no item uses yet</b> (count of rows). To show their prices, add the name to an item's Agmarknet names in the Items tab, or add a new item:
          <p>{m[1]}</p></div> : null; })()}
        <p className="muted">Prices are fetched automatically every few hours from Agmarknet (Karnataka).</p>
      </div>
      <div className="card"><h3>Stored days</h3><table><thead><tr><th>Date</th><th>Rows</th><th>Items</th><th>Mandis</th></tr></thead><tbody>
        {d.days.map((x: any) => <tr key={x.date}><td>{x.date}</td><td>{x.rows}</td><td>{x.items}</td><td>{x.mandis}</td></tr>)}</tbody></table></div>
      <div className="card"><h3>Sync log</h3><table><thead><tr><th>Started</th><th>Result</th><th>Rows</th><th>Message</th></tr></thead><tbody>
        {d.syncs.map((s: any) => <tr key={s.id}><td>{s.started_at}</td><td>{s.ok ? <span className="pill green">OK</span> : s.finished_at ? <span className="pill red">Failed</span> : "running"}</td><td>{s.rows}</td><td>{s.message}</td></tr>)}</tbody></table></div>
    </>
  );
}

function Notify() {
  const [f, setF] = useState({ title: "", body: "", role: "", district: "" }), [msg, setMsg] = useState("");
  return (
    <div className="card"><h3>Send a message to app users</h3>
      <div className="row"><label>Title<input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
        <label>To<select value={f.role} onChange={e => setF({ ...f, role: e.target.value })}><option value="">Everyone</option><option value="farmer">Farmers</option><option value="buyer">Buyers</option></select></label>
        <label>District<input value={f.district} onChange={e => setF({ ...f, district: e.target.value })} placeholder={DISTRICT_HINT} /></label></div>
      <textarea value={f.body} onChange={e => setF({ ...f, body: e.target.value })} placeholder="Message (Kannada and/or English)" />
      <div className="row" style={{ marginTop: 8 }}><button className="btn" disabled={!f.title || !f.body} onClick={() => confirm("Send this message?") && api("/api/admin/notify", { method: "POST", json: f }).then(r => setMsg(`Sent to ${r.sent} people.`)).catch(e => setMsg(e.message))}>Send</button>{msg && <span className="muted">{msg}</span>}</div>
    </div>
  );
}
