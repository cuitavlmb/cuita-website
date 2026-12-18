"use client";
import { fmtLocalDateTime } from "@/lib/timestamps";
import { useState, useMemo } from "react";
import { SCHOOL } from "@/config/school.config";
import {
  Plus, Edit, Trash2, Bus, User, Search, X, Users, Phone,
  MapPin, Check, Map, Route as RouteIcon,
} from "lucide-react";
import { useSchoolData, Route, Student, Staff, ClassItem } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";

const classLabel = (c: string, classList: ClassItem[]) => classList.find(cl => cl.id === c)?.name ?? c;
const fmtINR = (n: number) => `₹${n.toLocaleString("en-IN")}`;
/** History stamps in the viewer's browser time (server stamps are UTC). */
const fmtTs = (ts: string) => fmtLocalDateTime(ts) || ts;

// ── Route Students Modal ───────────────────────────────────────────────────────
function RouteStudentsModal({ route, students, onClose }: { route: Route; students: Student[]; onClose: () => void }) {
  const { classList } = useSchoolData();
  const CLASS_LIST = classList.map(c => c.id);
  const [search,         setSearch]         = useState("");
  const [filterClass,    setFilterClass]    = useState("All");
  const [filterSection,  setFilterSection]  = useState("All");

  const routeStudents = students.filter(s => s.hasTransport && s.transportRouteId === route.id);

  const availableClasses = useMemo(() => {
    const c = [...new Set(routeStudents.map(s => s.class))];
    return c.sort((a, b) => CLASS_LIST.indexOf(a) - CLASS_LIST.indexOf(b));
  }, [routeStudents, CLASS_LIST]);

  const availableSections = useMemo(() => {
    if (filterClass === "All") return [];
    return [...new Set(routeStudents.filter(s => s.class === filterClass).map(s => s.section))].sort();
  }, [routeStudents, filterClass]);

  const filtered = useMemo(() => routeStudents.filter(s => {
    if (filterClass   !== "All" && s.class   !== filterClass)   return false;
    if (filterSection !== "All" && s.section !== filterSection) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return s.name.toLowerCase().includes(q) || s.rollNo.toLowerCase().includes(q) ||
             s.admissionNumber?.toLowerCase().includes(q) || s.fatherPhone.includes(q) || s.motherPhone.includes(q);
    }
    return true;
  }), [routeStudents, filterClass, filterSection, search]);

  const totalVanFee = routeStudents.reduce((s, st) => s + st.fees.vanFee, 0);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 rounded-t-2xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-100 p-2 rounded-lg"><Bus className="w-5 h-5 text-blue-600" /></div>
            <div>
              <h2 className="text-lg font-black text-gray-800">{route.routeName}</h2>
              <p className="text-xs text-gray-500">{route.routeNo} · Bus {route.busNumber} · Driver: {route.driverName || "Not assigned"}</p>
            </div>
            <span className="ml-2 px-3 py-1 bg-blue-600 text-white text-sm font-bold rounded-full">{routeStudents.length} Students</span>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl"><X className="w-5 h-5 text-gray-500" /></button>
        </div>

        {/* Filters */}
        <div className="px-6 py-3 border-b border-gray-100 bg-gray-50 flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, roll no, phone…"
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>
          <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setFilterSection("All"); }}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
            <option value="All">All Classes ({routeStudents.length})</option>
            {availableClasses.map(c => <option key={c} value={c}>{classLabel(c, classList)} ({routeStudents.filter(s => s.class === c).length})</option>)}
          </select>
          <select value={filterSection} onChange={e => setFilterSection(e.target.value)} disabled={filterClass === "All"}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none disabled:opacity-50">
            <option value="All">All Sections</option>
            {availableSections.map(sec => <option key={sec} value={sec}>Section {sec} ({routeStudents.filter(s => s.class === filterClass && s.section === sec).length})</option>)}
          </select>
          {(filterClass !== "All" || filterSection !== "All" || search.trim()) && (
            <button onClick={() => { setSearch(""); setFilterClass("All"); setFilterSection("All"); }}
              className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1"><X className="w-3 h-3" /> Clear</button>
          )}
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr>
                {["#","Name","Class / Sec","Roll No","Drop Point","Father Phone","Van Fee"].map(h => (
                  <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-500 whitespace-nowrap ${h === "Van Fee" ? "text-right" : "text-left"} ${h === "Drop Point" ? "hidden md:table-cell" : ""} ${h === "Father Phone" ? "hidden lg:table-cell" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="py-16 text-center text-gray-400"><Users className="w-10 h-10 mx-auto mb-2 opacity-30" /><p>No students match the filter.</p></td></tr>
              ) : filtered.map((s, idx) => (
                <tr key={s.id} className="hover:bg-blue-50/40 transition-colors">
                  <td className="px-4 py-2.5 text-gray-400 text-xs">{idx + 1}</td>
                  <td className="px-4 py-2.5"><p className="font-semibold text-gray-800">{s.name}</p><p className="text-xs text-gray-400">{s.admissionNumber || s.regNo}</p></td>
                  <td className="px-4 py-2.5"><span className="inline-block px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">{classLabel(s.class, classList)} – {s.section}</span></td>
                  <td className="px-4 py-2.5 font-mono text-xs text-gray-600">{s.rollNo}</td>
                  <td className="px-4 py-2.5 hidden md:table-cell">
                    <span className="text-xs text-blue-700 font-medium flex items-center gap-1">
                      <MapPin className="w-3 h-3 flex-shrink-0" />{s.dropPoint || <span className="text-gray-400 italic">—</span>}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 hidden lg:table-cell text-xs text-gray-600"><span className="flex items-center gap-1"><Phone className="w-3 h-3" />{s.fatherPhone}</span></td>
                  <td className="px-4 py-2.5 text-right font-semibold text-emerald-700 text-xs">{fmtINR(s.fees.vanFee)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-100 px-6 py-3 bg-gray-50 rounded-b-2xl flex items-center justify-between text-xs text-gray-500">
          <span>Total van fee revenue: <strong className="text-emerald-700">{fmtINR(totalVanFee)} / year</strong></span>
          <button onClick={onClose} className="px-4 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg text-xs">Close</button>
        </div>
      </div>
    </div>
  );
}

// ── Add / Edit Route Modal ─────────────────────────────────────────────────────
function RouteModal({ route, students, onClose, onSave }: { route: Route | null; students: Student[]; onClose: () => void; onSave: (data: Partial<Route>) => void }) {
  const { schools, staffs, villages, routes, addStopToRoute, removeStopFromRoute } = useSchoolData();
  const confirm = useConfirm();
  const drivers = staffs.filter(s => s.role.toLowerCase().includes("driver"));

  // ── stops (villages attached to this route) ────────────────────────────────
  // A village is a stop on one route only. "Add Stop" offers every village not on
  // *this* route; picking one that is on another route moves it here (after a confirm).
  const [addStopId, setAddStopId] = useState<number | "">("");
  const [stopError, setStopError] = useState("");
  const pickableVillages = route
    ? villages.filter(v => !v.routeIds.includes(route.id)).sort((a, b) => a.name.localeCompare(b.name))
    : [];
  const currentRouteLabel = (v: { routeIds: number[] }) => {
    const r = routes.find(x => v.routeIds.includes(x.id));
    return r ? ` — now on ${r.routeName} (${r.routeNo}), will move here` : "";
  };

  const [busyStop, setBusyStop] = useState(false);
  const [stopNote, setStopNote] = useState("");

  // Every step (lookup, student count, confirm, save) is inside the try, so any failure shows under the picker.
  const handleAddStop = async () => {
    if (!addStopId || !route || busyStop) return;
    setStopError(""); setStopNote("");
    setBusyStop(true);
    try {
      // A village is on one route only: adding it here moves it (and its students) off its current route.
      const v = villages.find(x => x.id === Number(addStopId));
      if (!v) throw new Error("That village no longer exists. Refresh the page and try again.");
      const fromRoute = routes.find(r => (v.routeIds ?? []).includes(r.id) && r.id !== route.id);
      if (fromRoute) {
        const n = (students ?? []).filter(st => st.hasTransport && st.isActive !== false
          && (st.dropVillageId ? st.dropVillageId === v.id : st.dropPoint === v.name)).length;
        const ok = await confirm(
          `"${v.name}" is a stop on ${fromRoute.routeName} (${fromRoute.routeNo}). Move it to this route?` +
          (n ? ` ${n} student${n > 1 ? "s" : ""} using this drop point will move to this route's bus (${route.busNumber || "—"}).` : ""),
          { title: "Move village to this route?", confirmLabel: "Move" }
        );
        if (!ok) return;
      }
      const moved = await addStopToRoute(route.id, v.id);
      setAddStopId("");
      setStopNote(fromRoute
        ? `Moved "${v.name}" here${moved ? ` — ${moved} student${moved > 1 ? "s" : ""} now on this route's bus` : ""}.`
        : `Added "${v.name}" as a stop.`);
    } catch (e: any) {
      setStopError(e?.message || "Failed to add stop.");
    } finally {
      setBusyStop(false);
    }
  };

  const handleRemoveStop = async (villageId: number, name: string) => {
    if (!route || busyStop) return;
    setStopError(""); setStopNote("");
    try {
      if (!(await confirm(`Remove "${name}" as a stop on this route?`, { danger: true, confirmLabel: "Remove" }))) return;
      setBusyStop(true);
      await removeStopFromRoute(route.id, villageId);
      setStopNote(`Removed "${name}" from this route.`);
    } catch (e: any) {
      setStopError(e?.message || "Failed to remove stop.");
    } finally {
      setBusyStop(false);
    }
  };

  const [form, setForm] = useState<Partial<Route>>(route ? { ...route } : {
    routeNo: "", routeName: "", busNumber: "", driverName: "", driverPhone: "",
    driverSalary: 0, totalSeats: 0, monthlyFee: 0, areas: [], school: schools[0] || "",
  });
  const [touched,     setTouched]     = useState<Record<string, boolean>>({});
  const mark = (f: string) => setTouched(t => ({ ...t, [f]: true }));

  // ── input filters ──────────────────────────────────────────────────────────
  const alphaNum      = (v: string, max: number) => v.replace(/[^a-zA-Z0-9]/g,  "").slice(0, max);
  const alphaNumDash  = (v: string, max: number) => v.replace(/[^a-zA-Z0-9-]/g, "").slice(0, max);
  const alphaNumSpace = (v: string, max: number) => v.replace(/[^\p{L}\p{M}0-9 ]/gu, "").slice(0, max);
  const digitsOnly    = (v: string, max: number) => v.replace(/\D/g,             "").slice(0, max);

  // ── validation ─────────────────────────────────────────────────────────────
  const errs: Record<string, string> = {
    routeNo:   !String(form.routeNo  ||"").trim() ? "Required"
               : !/^[a-zA-Z0-9-]+$/.test(String(form.routeNo||"")) ? "Alphanumeric and hyphens only (no spaces)"
               : String(form.routeNo||"").length > 10 ? "Max 10 characters" : "",
    routeName: !String(form.routeName||"").trim() ? "Required"
               : String(form.routeName||"").length > 50 ? "Max 50 characters" : "",
    busNumber: !String(form.busNumber||"").trim() ? "Required"
               : !/^[a-zA-Z0-9]+$/.test(String(form.busNumber||"")) ? "Alphanumeric only (no spaces)"
               : String(form.busNumber||"").length > 20 ? "Max 20 characters" : "",
    driverPhone: form.driverPhone && String(form.driverPhone).trim()
               ? (!/^\d{10}$/.test(String(form.driverPhone)) ? "Must be exactly 10 digits" : "")
               : "",
  };
  const inputCls = (f: string) =>
    `w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 ${touched[f] && errs[f] ? "border-red-400 focus:ring-red-400" : "border-gray-200 focus:ring-blue-400"}`;

  // ── driver selection ───────────────────────────────────────────────────────
  const handleDriverSelect = (name: string) => {
    const driver = drivers.find(d => d.name === name);
    setForm(prev => ({
      ...prev,
      driverName:  name,
      driverPhone: driver ? digitsOnly(driver.phone || "", 10) : prev.driverPhone || "",
    }));
  };

  // ── save ───────────────────────────────────────────────────────────────────
  // Villages (name + distance) are managed exclusively from the Villages tab now —
  // this modal just carries the route's existing `areas` through unchanged.
  const handleSave = () => {
    const hasFieldErr = Object.values(errs).some(Boolean);
    if (hasFieldErr) {
      setTouched({ routeNo: true, routeName: true, busNumber: true, driverPhone: true });
      return;
    }
    onSave({ ...form, areas: route?.areas ?? [], school: form.school || schools[0] || SCHOOL.shortName });
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[95vh] flex flex-col">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between rounded-t-2xl z-10">
          <h2 className="text-lg font-black text-gray-800">{route ? "Edit Route" : "Add New Route"}</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Route Information</p>
            <div className="grid md:grid-cols-2 gap-4">

              {/* Route No */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Route No *</label>
                <input type="text" value={form.routeNo || ""}
                  onChange={e => setForm({ ...form, routeNo: alphaNumDash(e.target.value, 10) })}
                  onBlur={() => mark("routeNo")}
                  placeholder="e.g. RT001"
                  className={inputCls("routeNo")} />
                {touched.routeNo && errs.routeNo && <p className="text-xs text-red-600 mt-1">{errs.routeNo}</p>}
                <p className="text-xs text-gray-400 mt-0.5">{String(form.routeNo||"").length}/10</p>
              </div>

              {/* Route Name */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Route Name *</label>
                <input type="text" value={form.routeName || ""}
                  onChange={e => setForm({ ...form, routeName: alphaNumSpace(e.target.value, 50) })}
                  onBlur={() => mark("routeName")}
                  placeholder="e.g. City North Route"
                  className={inputCls("routeName")} />
                {touched.routeName && errs.routeName && <p className="text-xs text-red-600 mt-1">{errs.routeName}</p>}
                <p className="text-xs text-gray-400 mt-0.5">{String(form.routeName||"").length}/50</p>
              </div>

              {/* Bus Number */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Bus Number *</label>
                <input type="text" value={form.busNumber || ""}
                  onChange={e => setForm({ ...form, busNumber: alphaNum(e.target.value, 20) })}
                  onBlur={() => mark("busNumber")}
                  placeholder="e.g. KA01AB1234"
                  className={inputCls("busNumber")} />
                {touched.busNumber && errs.busNumber && <p className="text-xs text-red-600 mt-1">{errs.busNumber}</p>}
                <p className="text-xs text-gray-400 mt-0.5">{String(form.busNumber||"").length}/20</p>
              </div>

              {/* Driver Name — dropdown */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Driver Name</label>
                <select value={form.driverName || ""}
                  onChange={e => handleDriverSelect(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
                  <option value="">— Select Driver —</option>
                  {drivers.map(d => (
                    <option key={d.id} value={d.name}>{d.name}</option>
                  ))}
                </select>
                {drivers.length === 0 && (
                  <p className="text-xs text-amber-600 mt-1">No driver staff found. Add staff with Driver role first.</p>
                )}
              </div>

              {/* Driver Phone */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Driver Phone</label>
                <input type="text" inputMode="numeric" value={form.driverPhone || ""}
                  onChange={e => setForm({ ...form, driverPhone: digitsOnly(e.target.value, 10) })}
                  onBlur={() => mark("driverPhone")}
                  placeholder="10-digit mobile number"
                  className={inputCls("driverPhone")} />
                {touched.driverPhone && errs.driverPhone && <p className="text-xs text-red-600 mt-1">{errs.driverPhone}</p>}
                <p className="text-xs text-gray-400 mt-0.5">{String(form.driverPhone||"").length}/10</p>
              </div>

            </div>

            {/* Stops — pick existing villages from the master list, one at a time */}
            <div className="mt-4">
              <label className="block text-xs font-semibold text-gray-600 mb-1">Stops on this Route</label>
              {route ? (
                <>
                  {villages.filter(v => v.routeIds.includes(route.id)).length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {villages.filter(v => v.routeIds.includes(route.id)).sort((a, b) => a.name.localeCompare(b.name)).map(v => (
                        <span key={v.id} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-2.5 py-1 rounded-full">
                          <RouteIcon className="w-3 h-3" /> {v.name} ({v.distanceKm} km)
                          <button type="button" onClick={() => handleRemoveStop(v.id, v.name)} className="ml-0.5 hover:text-red-600">
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400 mb-2">No stops on this route yet.</p>
                  )}
                  <div className="flex gap-2">
                    <select value={addStopId} onChange={e => setAddStopId(e.target.value ? Number(e.target.value) : "")}
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
                      <option value="">— Select village to add as a stop —</option>
                      {pickableVillages.map(v => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.distanceKm} km){currentRouteLabel(v)}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={handleAddStop} disabled={!addStopId || busyStop}
                      className="px-3 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Add Stop
                    </button>
                  </div>
                  {pickableVillages.length === 0 && (
                    <p className="text-xs text-gray-400 mt-1">No more villages available. Add one from the <strong>Villages</strong> tab.</p>
                  )}
                  {stopError && <p className="text-xs text-red-600 mt-1">{stopError}</p>}
                  {stopNote && !stopError && <p className="text-xs text-emerald-600 mt-1">{stopNote}</p>}
                </>
              ) : (
                <p className="text-xs text-gray-400">You can add stops to this route after creating it. Manage villages from the <strong>Villages</strong> tab.</p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-100 px-6 py-4 flex gap-3 justify-end bg-gray-50 rounded-b-2xl">
          <button type="button" onClick={onClose} className="px-5 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-100">Cancel</button>
          <button type="button" onClick={handleSave} className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 flex items-center gap-2">
            {route ? "Update Route" : "Add Route"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Villages ─────────────────────────────────────────────────────────────────
// Independent master list — a village is created here with just a name + km,
// no route needed. It's "unassigned" (routeId null) until a route attaches it
// as a stop (RouteModal's "Add Stop"). This is still the only place villages
// are created, renamed, re-distanced, or deleted; moving a village to a
// different route happens by removing it as a stop from its current route
// (which frees it) and adding it as a stop on the new one.
function VillagesSection() {
  const { villages, addVillage, updateVillage, deleteVillage } = useSchoolData();
  const confirm = useConfirm();

  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKm, setNewKm] = useState("");
  const [addError, setAddError] = useState("");
  const [busy, setBusy] = useState(false);

  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editKm, setEditKm] = useState("");
  const [editError, setEditError] = useState("");

  const [rowError, setRowError] = useState<Record<number, string>>({});

  const sortedVillages = useMemo(() =>
    [...villages].sort((a, b) => a.name.localeCompare(b.name)),
  [villages]);

  const handleAdd = async () => {
    const name = newName.trim();
    const km = parseFloat(newKm);
    if (!name) { setAddError("Village name is required."); return; }
    if (!km || km <= 0) { setAddError("Enter a valid distance in km."); return; }
    if (villages.some(v => v.name.toLowerCase() === name.toLowerCase())) {
      setAddError(`"${name}" already exists.`); return;
    }
    setAddError(""); setBusy(true);
    try {
      await addVillage(name, km);
      setNewName(""); setNewKm(""); setShowAdd(false);
    } catch (e: any) {
      setAddError(e.message || "Failed to add village.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (v: { id: number; name: string; distanceKm: number }) => {
    setEditId(v.id); setEditName(v.name); setEditKm(String(v.distanceKm)); setEditError("");
  };

  const handleSaveEdit = async () => {
    if (editId == null) return;
    const name = editName.trim();
    const km = parseFloat(editKm);
    if (!name) { setEditError("Village name is required."); return; }
    if (!km || km <= 0) { setEditError("Enter a valid distance in km."); return; }
    setEditError(""); setBusy(true);
    try {
      await updateVillage(editId, { name, distanceKm: km });
      setEditId(null);
    } catch (e: any) {
      setEditError(e.message || "Failed to save changes.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (v: { id: number; name: string }) => {
    if (!(await confirm(`Delete village "${v.name}"? This cannot be undone.`, { danger: true, confirmLabel: "Delete" }))) return;
    setRowError(prev => { const n = { ...prev }; delete n[v.id]; return n; });
    try {
      await deleteVillage(v.id);
    } catch (e: any) {
      setRowError(prev => ({ ...prev, [v.id]: e.message || "Failed to delete village." }));
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-indigo-100 p-5">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <div>
          <h3 className="font-black text-gray-800">Villages</h3>
          <p className="text-xs text-gray-400 mt-0.5">{villages.length} villages</p>
        </div>
        <button onClick={() => { setShowAdd(v => !v); setAddError(""); }}
          className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors">
          <Plus className="w-4 h-4" /> Add Village
        </button>
      </div>

      {showAdd && (
        <div className="mb-5 bg-indigo-50 border border-indigo-200 rounded-xl p-4 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <input type="text" value={newName} onChange={e => setNewName(e.target.value)}
              placeholder="Village name"
              className="px-3 py-2 border-2 border-indigo-200 rounded-lg text-sm focus:outline-none focus:border-indigo-400" />
            <input type="text" inputMode="decimal" value={newKm} onChange={e => setNewKm(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="Distance (km)"
              className="px-3 py-2 border-2 border-indigo-200 rounded-lg text-sm focus:outline-none focus:border-indigo-400" />
          </div>
          {addError && <p className="text-xs text-red-600">{addError}</p>}
          <button onClick={handleAdd} disabled={busy}
            className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50">
            <Check className="w-4 h-4" /> {busy ? "Adding…" : "Add Village"}
          </button>
        </div>
      )}

      <div className="border border-gray-100 rounded-xl overflow-hidden">
        <div className="grid grid-cols-[1.5fr_auto_auto_auto] bg-gray-50 border-b border-gray-100 px-4 py-2.5 text-xs font-bold text-gray-400 uppercase tracking-wide">
          <span>Village</span>
          <span className="w-20 text-center">KM</span>
          <span className="w-10 text-center">Edit</span>
          <span className="w-10 text-center">Del</span>
        </div>

        {sortedVillages.map((v, idx) => (
          <div key={v.id} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50/50"}>
            {editId === v.id ? (
              <div className="px-4 py-3 bg-indigo-50 border-b border-indigo-100 space-y-2">
                <div className="grid sm:grid-cols-2 gap-2">
                  <input type="text" value={editName} onChange={e => setEditName(e.target.value)}
                    className="px-2 py-1.5 border-2 border-indigo-200 rounded-lg text-sm focus:outline-none focus:border-indigo-400" />
                  <input type="text" inputMode="decimal" value={editKm} onChange={e => setEditKm(e.target.value.replace(/[^0-9.]/g, ""))}
                    className="px-2 py-1.5 border-2 border-indigo-200 rounded-lg text-sm focus:outline-none focus:border-indigo-400" />
                </div>
                {editError && <p className="text-xs text-red-600">{editError}</p>}
                <div className="flex gap-2">
                  <button onClick={handleSaveEdit} disabled={busy} className="flex items-center gap-1 px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50">
                    <Check className="w-3 h-3" /> {busy ? "Saving…" : "Save"}
                  </button>
                  <button onClick={() => setEditId(null)} className="flex items-center gap-1 px-3 py-1 border border-gray-200 text-gray-600 rounded-lg text-xs font-semibold hover:bg-gray-50">
                    <X className="w-3 h-3" /> Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-[1.5fr_auto_auto_auto] items-center px-4 py-3 border-b border-gray-100 last:border-0">
                <span className="text-sm font-semibold text-gray-700">{v.name}</span>
                <span className="w-20 text-center text-sm text-gray-600">{v.distanceKm}</span>
                <span className="w-10 flex justify-center">
                  <button onClick={() => startEdit(v)} className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                </span>
                <span className="w-10 flex justify-center">
                  <button onClick={() => handleDelete(v)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              </div>
            )}
            {rowError[v.id] && <p className="px-4 pb-3 text-xs text-red-600 -mt-2">{rowError[v.id]}</p>}
          </div>
        ))}
        {sortedVillages.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-gray-400">No villages yet — add one above.</p>
        )}
      </div>
    </div>
  );
}

// ── Main TransportManagement ───────────────────────────────────────────────────
export function TransportManagement() {
  const { routes, students, staffs, updateStaff, addRoute, updateRoute, deleteRoute } = useSchoolData();
  const confirm = useConfirm();

  // Keep the driver's Staff record (Assigned Route, read-only there) in sync with
  // whichever route actually names them as driver — Transportation → Edit Route is
  // the only place this link is set.
  const syncDriverAssignment = async (routeLabel: string, newDriverName?: string, oldDriverName?: string) => {
    if (oldDriverName && oldDriverName !== newDriverName) {
      const prevDriver = staffs.find(s => s.name === oldDriverName && s.role.toLowerCase().includes("driver"));
      if (prevDriver && prevDriver.assignedTo === routeLabel) {
        await updateStaff(prevDriver.id, { ...prevDriver, assignedTo: "" }, `Unassigned from route ${routeLabel}`);
      }
    }
    if (newDriverName && newDriverName !== oldDriverName) {
      const newDriver = staffs.find(s => s.name === newDriverName && s.role.toLowerCase().includes("driver"));
      if (newDriver && newDriver.assignedTo !== routeLabel) {
        await updateStaff(newDriver.id, { ...newDriver, assignedTo: routeLabel }, `Assigned to route ${routeLabel}`);
      }
    }
  };

  const [activeTab,    setActiveTab]    = useState<"routes"|"villages">("routes");
  const [showModal,    setShowModal]    = useState(false);
  const [editingRoute, setEditingRoute] = useState<Route | null>(null);
  const [viewStudents, setViewStudents] = useState<Route | null>(null);
  const [searchTerm,   setSearchTerm]  = useState("");

  const filteredRoutes = useMemo(() => routes.filter(r => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return r.routeName.toLowerCase().includes(q) || r.routeNo.toLowerCase().includes(q) || r.driverName.toLowerCase().includes(q);
  }), [routes, searchTerm]);

  const handleSave = async (data: Partial<Route>) => {
    if (editingRoute) {
      if (!(await confirm(`Save changes to route "${editingRoute.routeName}"?`))) return;
      // Per-stop fees are exclusively owned by Fee Structure > Transport Fee — never
      // regenerate/overwrite them here. A newly added stop just has no fee yet; it
      // shows up blank there for the admin to price, instead of inheriting a
      // class-wide average that would silently overwrite every other stop's real fee.
      const ch: string[] = [];
      if (data.driverName !== editingRoute.driverName)  ch.push(`Driver: ${editingRoute.driverName} → ${data.driverName}`);
      if (data.busNumber  !== editingRoute.busNumber)   ch.push(`Bus: ${editingRoute.busNumber} → ${data.busNumber}`);
      if (data.monthlyFee !== editingRoute.monthlyFee)  ch.push(`Base fee: ${fmtINR(editingRoute.monthlyFee)} → ${fmtINR(data.monthlyFee || 0)}`);
      if (data.routeName  !== editingRoute.routeName)   ch.push(`Name: "${editingRoute.routeName}" → "${data.routeName}"`);
      await updateRoute(editingRoute.id, data, ch.join("; ") || "Route updated");
      await syncDriverAssignment(`${data.routeName} (${data.routeNo})`, data.driverName, editingRoute.driverName);
    } else {
      if (!(await confirm(`Add new route "${data.routeName}"?`))) return;
      await addRoute(data as any);
      await syncDriverAssignment(`${data.routeName} (${data.routeNo})`, data.driverName, undefined);
    }
    setShowModal(false);
    setEditingRoute(null);
  };

  const handleDelete = async (id: number, name: string) => {
    const assigned = students.filter(s => s.hasTransport && s.transportRouteId === id).length;
    if (assigned > 0) {
      await confirm(`This route has ${assigned} student(s) assigned. Please reassign them before deleting this route.`, { title: "Cannot Delete", danger: true, confirmLabel: "OK" });
      return;
    }
    if (!(await confirm(`Delete route "${name}"? This will remove all per-class fee data for this route.`, { danger: true, confirmLabel: "Delete" }))) return;
    const route = routes.find(r => r.id === id);
    await deleteRoute(id);
    if (route) await syncDriverAssignment(`${route.routeName} (${route.routeNo})`, undefined, route.driverName);
  };

  const totalRevenue = useMemo(() =>
    routes.reduce((sum, r) => sum + students.filter(s => s.hasTransport && s.transportRouteId === r.id).reduce((s, st) => s + st.fees.vanFee, 0), 0),
    [routes, students]
  );

  const totalTransportStudents = useMemo(() => students.filter(s => s.hasTransport).length, [students]);

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
        {[
          { label: "Total Routes",        value: String(routes.length),                         color: "text-blue-700",    bg: "bg-blue-50"   },
          { label: "Students on Vans",    value: String(totalTransportStudents),                color: "text-emerald-700", bg: "bg-emerald-50"},
          { label: "Van Fee Revenue/yr",  value: fmtINR(totalRevenue),    color: "text-purple-700",  bg: "bg-purple-50" },
        ].map(c => (
          <div key={c.label} className={`min-w-0 ${c.bg} rounded-xl p-3 sm:p-4`}>
            <p className={`text-2xl font-black ${c.color} break-words`}>{c.value}</p>
            <p className="text-xs text-gray-500 mt-1">{c.label}</p>
          </div>
        ))}
      </div>

      {/* Tab switcher */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-1.5 flex gap-1 w-fit">
        <button onClick={() => setActiveTab("routes")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${activeTab === "routes" ? "bg-[#0f1e3d] text-white shadow-sm" : "text-gray-500 hover:bg-gray-50 hover:text-gray-800"}`}>
          <Bus className={`w-4 h-4 ${activeTab === "routes" ? "text-white" : "text-blue-600"}`} /> Routes
        </button>
        <button onClick={() => setActiveTab("villages")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${activeTab === "villages" ? "bg-[#0f1e3d] text-white shadow-sm" : "text-gray-500 hover:bg-gray-50 hover:text-gray-800"}`}>
          <Map className={`w-4 h-4 ${activeTab === "villages" ? "text-white" : "text-indigo-600"}`} /> Villages
        </button>
      </div>

      {activeTab === "villages" && <VillagesSection />}

      {activeTab === "routes" && (
      <>
      {/* Search + Add */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-col md:flex-row gap-3 items-start md:items-center justify-between">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 min-w-[160px] md:flex-none">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="text" placeholder="Search route / driver…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
              className="w-full md:w-56 pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>
          <button onClick={() => { setEditingRoute(null); setShowModal(true); }}
            className="flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-semibold flex-shrink-0 w-full sm:w-auto">
            <Plus className="w-4 h-4" /> Add Route
          </button>
        </div>
      </div>

      <>
          {/* Route Cards */}
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredRoutes.map(route => {
              const routeStudents = students.filter(s => s.hasTransport && s.transportRouteId === route.id);
              return (
                <div key={route.id} className="bg-white rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all overflow-hidden flex flex-col">
                  {/* Card Header */}
                  <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-4 text-white">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2"><Bus className="w-5 h-5 text-blue-200" /><span className="font-black text-lg">{route.routeNo}</span></div>
                      <div className="flex gap-1">
                        <button onClick={() => setViewStudents(route)} className="p-1.5 bg-white/20 hover:bg-white/30 rounded-lg transition-colors" title="View students"><Users className="w-4 h-4" /></button>
                        <button onClick={() => { setEditingRoute(route); setShowModal(true); }} className="p-1.5 bg-white/20 hover:bg-white/30 rounded-lg"><Edit className="w-4 h-4" /></button>
                        <button onClick={() => handleDelete(route.id, route.routeName)} className="p-1.5 bg-white/20 hover:bg-red-500/50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                    <h3 className="font-bold text-white/90 text-sm leading-tight">{route.routeName}</h3>
                    <p className="text-blue-200 text-xs mt-0.5">Bus: {route.busNumber}</p>
                  </div>

                  {/* Card Body */}
                  <div className="p-4 space-y-3 flex-1">
                    <div className="flex items-center gap-2 text-sm">
                      <User className="w-4 h-4 text-gray-400 flex-shrink-0" />
                      <div><p className="font-semibold text-gray-700">{route.driverName || <span className="text-gray-400 font-normal italic">Not assigned</span>}</p><p className="text-xs text-gray-400">{route.driverPhone}</p></div>
                    </div>

                    {/* Areas */}
                    {route.areas && route.areas.length > 0 && (
                      <div className="flex items-start gap-1.5">
                        <RouteIcon className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                        <p className="text-xs text-gray-500 leading-relaxed">
                          {route.areas.map(a => a.name).join(" → ")}
                        </p>
                      </div>
                    )}

                    <button onClick={() => setViewStudents(route)}
                      className="w-full bg-blue-50 text-blue-600 border border-blue-200 text-xs font-semibold py-2 rounded-lg hover:bg-blue-100 transition-colors flex items-center justify-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> View {routeStudents.length} Students
                    </button>
                  </div>

                </div>
              );
            })}
          </div>
          {filteredRoutes.length === 0 && (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-16 text-center text-gray-400">
              <Bus className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm">{routes.length === 0 ? "No routes added yet. Click \"Add Route\" to get started." : "No routes match the search."}</p>
            </div>
          )}
        </>
      </>
      )}

      {/* Modals */}
      {showModal && <RouteModal route={editingRoute} students={students} onClose={() => { setShowModal(false); setEditingRoute(null); }} onSave={handleSave} />}
      {viewStudents && <RouteStudentsModal route={viewStudents} students={students} onClose={() => setViewStudents(null)} />}
    </div>
  );
}
