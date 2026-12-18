"use client";
import { fmtLocalDateTime } from "@/lib/timestamps";
import { useState, useMemo, useEffect } from "react";
import { GraduationCap, Bus, Edit, Save, X, CheckCircle, ArrowUpDown, ArrowUp, ArrowDown, History, User2, Clock } from "lucide-react";
import { useSchoolData, ClassFeeStructure, ClassItem } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { CurrencyInput } from "@/components/shared/CurrencyInput";

const classLabel  = (c: string, classList: ClassItem[]) => classList.find(cl => cl.id === c)?.name ?? c;
const typeLabel   = (t: string) => t === "New Admission" ? "NA" : "Reg";
/** History stamps in the viewer's browser time (server stamps are UTC). */
const fmtTs = (ts: string) => fmtLocalDateTime(ts) || ts;
type Tab = "academic" | "transport";

type SortCol = "class" | "studentType" | "applicationFee" | "admissionFee" | "tuitionFee" | "sportsFee" | "examinationFee" | "uniformFee" | "culturalActivitiesFee" | "annualDayFee" | "booksFee" | "otherFee" | "hostelFee" | "developmentFee" | "total";
type SortDir = "asc" | "desc";

// ── Academic Fee Tab ───────────────────────────────────────────────────────────
function AcademicFeeTab() {
  const { feeStructures, saveFeeStructure, classList, currentUser } = useSchoolData();
  const isSuperAdmin = currentUser.role === "super_admin";
  const confirm = useConfirm();
  const [filterType,    setFilterType]    = useState<"All"|"Regular"|"New Admission">("All");
  const [filterClass,   setFilterClass]   = useState<string>("All Classes");
  const [editingId,     setEditingId]     = useState<string|null>(null);
  const [editForm,      setEditForm]      = useState<ClassFeeStructure|null>(null);
  const [sortCol,       setSortCol]       = useState<SortCol>("class");
  const [sortDir,       setSortDir]       = useState<SortDir>("asc");
  const [saveError,     setSaveError]     = useState<string|null>(null);
  const [saving,        setSaving]        = useState(false);

  const CLASS_ORDER: Record<string,number> = Object.fromEntries(
    classList.map((c, i) => [c.id, i])
  );

  const classOptions = useMemo(() => classList.map(c => c.id), [classList]);

  const displayed = useMemo(() => {
    const rows = feeStructures.filter(fs => {
      if (filterType !== "All" && fs.studentType !== filterType) return false;
      if (filterClass !== "All Classes" && fs.class !== filterClass) return false;
      return true;
    });

    return [...rows].sort((a, b) => {
      let va: string | number = 0;
      let vb: string | number = 0;
      switch (sortCol) {
        case "class":         va = CLASS_ORDER[a.class] ?? 99; vb = CLASS_ORDER[b.class] ?? 99; break;
        case "studentType":   va = a.studentType; vb = b.studentType; break;
        case "applicationFee":va = a.applicationFee; vb = b.applicationFee; break;
        case "admissionFee":  va = a.admissionFee||0; vb = b.admissionFee||0; break;
        case "tuitionFee":    va = a.tuitionFee; vb = b.tuitionFee; break;
        case "sportsFee":     va = a.sportsFee||0; vb = b.sportsFee||0; break;
        case "examinationFee":va = a.examinationFee||0; vb = b.examinationFee||0; break;
        case "uniformFee":    va = a.uniformFee||0; vb = b.uniformFee||0; break;
        case "culturalActivitiesFee": va = a.culturalActivitiesFee||0; vb = b.culturalActivitiesFee||0; break;
        case "annualDayFee":  va = a.annualDayFee||0; vb = b.annualDayFee||0; break;
        case "booksFee":      va = a.booksFee||0; vb = b.booksFee||0; break;
        case "otherFee":      va = a.otherFee||0; vb = b.otherFee||0; break;
        case "developmentFee":va = a.developmentFee; vb = b.developmentFee; break;
        case "hostelFee":         va = a.hostelFee||0; vb = b.hostelFee||0; break;
        case "total":
          // Matches the visible BASE_FIELDS columns exactly (schoolFee excluded —
          // its column is hidden on this screen, see BASE_FIELDS comment above).
          va = (a.applicationFee||0)+(a.admissionFee||0)+(a.tuitionFee||0)+
               (a.sportsFee||0)+(a.examinationFee||0)+(a.uniformFee||0)+(a.culturalActivitiesFee||0)+
               (a.annualDayFee||0)+(a.booksFee||0)+(a.otherFee||0)+(a.developmentFee||0);
          vb = (b.applicationFee||0)+(b.admissionFee||0)+(b.tuitionFee||0)+
               (b.sportsFee||0)+(b.examinationFee||0)+(b.uniformFee||0)+(b.culturalActivitiesFee||0)+
               (b.annualDayFee||0)+(b.booksFee||0)+(b.otherFee||0)+(b.developmentFee||0);
          break;
      }
      if (typeof va === "string" && typeof vb === "string") {
        return sortDir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return sortDir === "asc" ? (va as number) - (vb as number) : (vb as number) - (va as number);
    });
  }, [feeStructures, filterType, filterClass, sortCol, sortDir]);

  const handleSort = (col: SortCol) => {
    if (sortCol === col) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortCol(col); setSortDir("asc"); }
  };

  const renderSortIcon = (col: SortCol) => {
    if (sortCol !== col) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === "asc"
      ? <ArrowUp className="w-3 h-3 text-blue-500" />
      : <ArrowDown className="w-3 h-3 text-blue-500" />;
  };

  const renderSortTh = (col: SortCol, label: string, cls = "", key?: string) => (
    <th
      key={key}
      className={`py-3 px-4 font-black text-gray-800 whitespace-nowrap cursor-pointer select-none hover:bg-green-100 transition-colors ${cls}`}
      onClick={() => handleSort(col)}>
      <span className="flex items-center gap-1">{label}{renderSortIcon(col)}</span>
    </th>
  );

  const startEdit = (fs: ClassFeeStructure) => {
    setEditForm({ ...fs });
    setEditingId(`${fs.school}-${fs.class}-${fs.section??""}-${fs.studentType}`);
  };
  const cancelEdit = () => { setEditForm(null); setEditingId(null); setSaveError(null); };
  const saveEdit = async () => {
    if (!editForm) return;
    if (!(await confirm("Save changes to this fee structure?"))) return;
    setSaving(true); setSaveError(null);
    try {
      const original = feeStructures.find(s =>
        s.school === editForm.school && s.class === editForm.class &&
        s.studentType === editForm.studentType && (s.section ?? "") === (editForm.section ?? "")
      );
      const diffs: string[] = [];
      if (original) {
        for (const [label, key] of FIELDS) {
          const oldVal = Number((original as any)[key]) || 0;
          const newVal = Number((editForm as any)[key]) || 0;
          if (oldVal === newVal) continue;
          diffs.push(`${label}: ₹${oldVal.toLocaleString("en-IN")} → ₹${newVal.toLocaleString("en-IN")}`);
        }
      }
      await saveFeeStructure(
        { ...editForm, lastUpdatedBy:currentUser.name, lastUpdatedAt:new Date().toISOString() },
        diffs.length > 0 ? diffs.join("; ") : undefined
      );
      cancelEdit();
    } catch (e: any) {
      setSaveError(e.message || "Save failed — check DB connection");
    } finally {
      setSaving(false);
    }
  };

  // School Fee stays out of this list (no longer shown/edited here), and is
  // also excluded from the "Total" column below so Total always matches the
  // sum of what's visible. Its stored value and downstream usage elsewhere
  // (feeCalc.ts, receipts, parent/mobile) are untouched — a student's real
  // total fee still includes it, this table's Total is visible-columns-only.
  const BASE_FIELDS: [string, keyof ClassFeeStructure, SortCol][] = [
    ["Application Fee","applicationFee","applicationFee"],
    ["Admission Fee","admissionFee","admissionFee"],
    ["Tuition Fee","tuitionFee","tuitionFee"],
    ["Sports Fee","sportsFee","sportsFee"],
    ["Examination Fee","examinationFee","examinationFee"],
    ["Uniform Fee","uniformFee","uniformFee"],
    ["Cultural Activities","culturalActivitiesFee","culturalActivitiesFee"],
    ["Annual Day","annualDayFee","annualDayFee"],
    ["Books Fee","booksFee","booksFee"],
    ["Others Fee","otherFee","otherFee"],
    ["Dev. Fee","developmentFee","developmentFee"],
  ];
  // Hostel is optional per-student (not every student boards), so it's kept out of the
  // core Total and rendered as a trailing reference column instead. hostelMonthlyRate
  // ("Hostel Fee/mo") is a superseded legacy field (not driven from any form, not used
  // in any billing calc) so it's dropped entirely rather than just hidden.
  const HOSTEL_FIELDS: [string, keyof ClassFeeStructure, SortCol][] = [
    ["Hostel Fee","hostelFee","hostelFee"],
  ];
  const FIELDS = [...BASE_FIELDS, ...HOSTEL_FIELDS];

  const recentHistory = useMemo(() => {
    return feeStructures
      .flatMap(fs => (fs.editHistory || []).map(h => ({
        ...h, school: fs.school, class: fs.class, section: fs.section, studentType: fs.studentType,
      })))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 30);
  }, [feeStructures]);

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-wrap gap-3 items-center">
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Student Type</label>
          <select value={filterType} onChange={e=>setFilterType(e.target.value as any)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400">
            <option value="All">All Types</option>
            <option value="Regular">Regular</option>
            <option value="New Admission">New Admission</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Class</label>
          <select value={filterClass} onChange={e=>setFilterClass(e.target.value)}
            className="px-3 py-2 border border-blue-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-blue-50">
            <option value="All Classes">All Classes</option>
            {classOptions.map(c=><option key={c} value={c}>{classLabel(c, classList)}</option>)}
          </select>
        </div>
        <div className="ml-auto text-xs text-gray-400 flex items-center gap-1.5">
          <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
          Click column headers to sort · Click <Edit className="w-3 h-3 inline" /> to edit fee values.
        </div>
      </div>

      {saveError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-700 flex items-center justify-between">
          <span><strong>Save failed:</strong> {saveError}</span>
          <button onClick={() => setSaveError(null)} className="text-rose-400 hover:text-rose-600"><X className="w-4 h-4" /></button>
        </div>
      )}
      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[960px]">
            <thead>
              <tr className="bg-gradient-to-r from-green-50 to-emerald-50 border-b-2 border-green-200">
                {renderSortTh("class" as SortCol, "Class", "text-left")}
                {renderSortTh("studentType" as SortCol, "Type", "text-left")}
                {BASE_FIELDS.map(([lbl,,col]) => renderSortTh(col, lbl, "text-right", lbl))}
                {renderSortTh("total" as SortCol, "Total", "text-right")}
                {HOSTEL_FIELDS.map(([lbl,,col]) => renderSortTh(col, lbl, "text-right", lbl))}
                <th className="sticky right-0 z-10 bg-gradient-to-r from-green-50 to-emerald-50 text-center py-3 px-4 font-black text-gray-800 border-l-2 border-green-200">Edit</th>
              </tr>
            </thead>
            <tbody>
              {displayed.length === 0 ? (
                <tr><td colSpan={FIELDS.length+4} className="text-center py-12 text-gray-400 text-sm">
                  No fee structure found for this school/type combination.
                  <br/><span className="text-xs">Ensure the GCP Cloud SQL instance is running.</span>
                </td></tr>
              ) : displayed.map(fs => {
                const id = `${fs.school}-${fs.class}-${fs.section??""}-${fs.studentType}`;
                const isEditing = editingId === id;
                const d = isEditing ? editForm! : fs;
                const total = (d.applicationFee||0) + (d.admissionFee||0) + (d.tuitionFee||0) +
                              (d.sportsFee||0) + (d.examinationFee||0) + (d.uniformFee||0) + (d.culturalActivitiesFee||0) +
                              (d.annualDayFee||0) + (d.booksFee||0) + (d.otherFee||0) +
                              (d.developmentFee||0);
                return (
                  <tr key={id} className={`border-b border-gray-50 hover:bg-gray-50 ${isEditing?"bg-blue-50":""}`}>
                    <td className="py-3 px-4 font-semibold text-gray-800">{classLabel(fs.class, classList)}</td>
                    <td className="py-3 px-4">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${fs.studentType==="New Admission"?"bg-blue-100 text-blue-700":"bg-gray-100 text-gray-700"}`}>
                        {typeLabel(fs.studentType)}
                      </span>
                    </td>
                    {BASE_FIELDS.map(([, field]) => (
                      <td key={field as string} className="py-3 px-4 text-right">
                        {isEditing ? (
                          <CurrencyInput value={(d as any)[field]||0}
                            onChange={n=>setEditForm({...d,[field]:n})}
                            className="w-28 px-2 py-1 border border-blue-300 rounded text-sm text-right focus:outline-none focus:ring-1 focus:ring-blue-400"/>
                        ) : (
                          <span className="text-gray-700">₹{((fs as any)[field]||0).toLocaleString("en-IN")}</span>
                        )}
                      </td>
                    ))}
                    <td className="py-3 px-4 text-right font-bold text-green-600">₹{total.toLocaleString("en-IN")}</td>
                    {HOSTEL_FIELDS.map(([, field]) => (
                      <td key={field as string} className="py-3 px-4 text-right">
                        {isEditing ? (
                          <CurrencyInput value={(d as any)[field]||0}
                            onChange={n=>setEditForm({...d,[field]:n})}
                            className="w-28 px-2 py-1 border border-blue-300 rounded text-sm text-right focus:outline-none focus:ring-1 focus:ring-blue-400"/>
                        ) : (
                          <span className="text-gray-700">₹{((fs as any)[field]||0).toLocaleString("en-IN")}</span>
                        )}
                      </td>
                    ))}
                    <td className={`sticky right-0 z-10 py-3 px-4 text-center border-l-2 border-gray-200 ${isEditing?"bg-blue-50":"bg-white"}`}>
                      {isEditing ? (
                        <div className="flex items-center justify-center gap-1">
                          <button onClick={saveEdit} disabled={saving}
                            className="p-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-60" title="Save">
                            {saving ? <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin block"/> : <Save className="w-3.5 h-3.5"/>}
                          </button>
                          <button onClick={cancelEdit} disabled={saving} className="p-1.5 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400" title="Cancel"><X className="w-3.5 h-3.5"/></button>
                        </div>
                      ) : isSuperAdmin ? (
                        <button onClick={()=>startEdit(fs)} className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-lg" title="Edit"><Edit className="w-3.5 h-3.5"/></button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit History — visible to Super Admin only */}
      {isSuperAdmin && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
            <History className="w-4 h-4 text-amber-500" />
            <h3 className="font-black text-gray-700 text-sm">Recent Fee Structure Edits</h3>
          </div>
          {recentHistory.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-sm">No edits recorded yet.</div>
          ) : (
            <div className="divide-y divide-gray-50 max-h-96 overflow-y-auto">
              {recentHistory.map((entry, i) => (
                <div key={i} className="px-4 py-3">
                  <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">{entry.school}</span>
                      <span className="text-xs font-semibold text-gray-700">{classLabel(entry.class, classList)}{entry.section ? ` / ${entry.section}` : ""}</span>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${entry.studentType==="New Admission"?"bg-blue-100 text-blue-700":"bg-gray-100 text-gray-700"}`}>{entry.studentType}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-400">
                      <span className="flex items-center gap-1"><User2 className="w-3 h-3" />{entry.editedBy}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{fmtTs(entry.timestamp)}</span>
                    </div>
                  </div>
                  <p className="text-xs text-gray-700 bg-gray-50 rounded p-1.5 border border-gray-100">{entry.changes}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Transport Fee Tab ──────────────────────────────────────────────────────────
function TransportFeeTab() {
  const { villages, transportRatePerKm, updateTransportRatePerKm, currentUser } = useSchoolData();
  const isSuperAdmin = currentUser.role === "super_admin";
  const confirm = useConfirm();

  const allVillages = useMemo(() =>
    [...villages].sort((a, b) => a.name.localeCompare(b.name)),
  [villages]);

  const [rateInput, setRateInput] = useState(transportRatePerKm || 0);
  const [rateSaving, setRateSaving] = useState(false);
  const [rateSaved, setRateSaved] = useState(false);
  const [rateError, setRateError] = useState<string|null>(null);
  useEffect(() => { setRateInput(transportRatePerKm || 0); }, [transportRatePerKm]);

  const handleSaveRate = async () => {
    if (!(await confirm(`Set the transport rate to ₹${rateInput}/km? This updates every village's computed van fee.`))) return;
    setRateSaving(true); setRateError(null);
    try {
      await updateTransportRatePerKm(rateInput);
      setRateSaved(true);
      setTimeout(() => setRateSaved(false), 2500);
    } catch (e: any) {
      setRateError(e.message || "Save failed");
    } finally {
      setRateSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Rate per km */}
      <div className="bg-white rounded-xl shadow-sm border-2 border-teal-200 p-4">
        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Transport Rate</p>
        <p className="text-xs text-gray-400 mb-3">Every village's yearly van fee is computed as distance (km) × this rate — the same rate applies to every route and class. Add or edit a village's distance in Transport Management.</p>
        <div className="flex items-end gap-3 flex-wrap">
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">₹ per km (yearly fee = km × rate)</label>
            <div className="flex items-center gap-1">
              <span className="text-gray-400 text-sm">₹</span>
              <CurrencyInput value={rateInput} onChange={setRateInput}
                disabled={!isSuperAdmin}
                className="w-28 px-2 py-1.5 border border-gray-200 rounded text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-teal-500 focus:border-teal-400 disabled:bg-gray-50" />
              <span className="text-gray-400 text-sm">/ km</span>
            </div>
          </div>
          {isSuperAdmin && (
            <button onClick={handleSaveRate} disabled={rateSaving || rateInput === transportRatePerKm}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 ${
                rateSaved ? "bg-emerald-500 text-white" : "bg-teal-600 text-white hover:bg-teal-700"
              }`}>
              {rateSaving
                ? <><span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"/> Saving…</>
                : rateSaved
                  ? <><CheckCircle className="w-3.5 h-3.5"/> Saved!</>
                  : <><Save className="w-3.5 h-3.5"/> Save Rate</>}
            </button>
          )}
        </div>
        {rateError && <p className="text-xs text-red-600 mt-2">{rateError}</p>}
      </div>

      {/* All villages — flat list, no per-route grouping. Manage/add villages in Transport Management → Villages. */}
      <div className="bg-white rounded-xl border-2 border-gray-200 overflow-hidden">
        {allVillages.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-gray-400">No villages added yet — add villages in Transport Management → Villages.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-gradient-to-r from-cyan-50 to-teal-50">
                  <th className="text-left py-3 px-4 font-black text-gray-800 border-r border-gray-200">Village</th>
                  <th className="text-center py-3 px-4 font-black text-gray-800 border-r border-gray-200">Distance (km)</th>
                  <th className="text-right py-3 px-4 font-black text-gray-800">Yearly Fee</th>
                </tr>
              </thead>
              <tbody>
                {allVillages.map(v => (
                  <tr key={v.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-2.5 px-4 font-semibold text-gray-700 border-r border-gray-100">{v.name}</td>
                    <td className="py-2.5 px-4 text-center text-gray-600 border-r border-gray-100">{v.distanceKm}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-teal-700">₹{Math.round(v.distanceKm * transportRatePerKm).toLocaleString("en-IN")}</td>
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

// ── Main ───────────────────────────────────────────────────────────────────────
export function FeeStructureManagement() {
  const [activeTab, setActiveTab] = useState<Tab>("academic");
  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-1.5 flex gap-1.5">
        <button onClick={() => setActiveTab("academic")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors ${activeTab==="academic"?"bg-[#0f1e3d] text-white":"text-gray-500 hover:bg-gray-50"}`}>
          <GraduationCap className="w-4 h-4"/> Academic Fees
        </button>
        <button onClick={() => setActiveTab("transport")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors ${activeTab==="transport"?"bg-[#0f1e3d] text-white":"text-gray-500 hover:bg-gray-50"}`}>
          <Bus className="w-4 h-4"/> Transport Fees
        </button>
      </div>
      {activeTab === "academic" ? <AcademicFeeTab /> : <TransportFeeTab />}
    </div>
  );
}
