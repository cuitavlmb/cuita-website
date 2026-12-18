"use client";
import { useState, useMemo, useRef } from "react";
import { SCHOOL } from "@/config/school.config";
import {
  BookOpen, Plus, Trash2, Search, ArrowLeft,
  User, Upload,
  Hash, Phone, MapPin, Images, School, Check, Tag, Award, Pencil, X, ChevronDown, ChevronUp, Lock,
} from "lucide-react";
import { useSchoolData, MasterSubjectType, MasterSubject, ClassItem, Student } from "@/context/SuperAdminDataContext";
import PersonAvatar, { notifyPhotoUploaded } from "@/components/shared/PersonAvatar";

type AcadSection = "subjects"|"classes"|"posters";
const SECTIONS: {id:AcadSection;label:string;icon:React.ElementType;color:string}[] = [
  {id:"subjects",label:"Subjects",icon:BookOpen,color:"text-blue-600"},
  {id:"classes", label:"Classes",icon:School,color:"text-emerald-600"},
  {id:"posters", label:"Student Photos",icon:Images,color:"text-rose-600"},
];

// ── Subjects Section ──────────────────────────────────────────────────────────
// ── Confirmation dialog ────────────────────────────────────────────────────────
function ConfirmDialog({ msg, onOk, onCancel }: { msg: string; onOk: ()=>void; onCancel: ()=>void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 p-6 max-w-sm w-full mx-4">
        <p className="text-gray-800 font-semibold text-sm leading-relaxed mb-5">{msg}</p>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} className="px-4 py-2 border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
            Cancel
          </button>
          <button onClick={onOk} className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition-colors">
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

// Oral: Yes / No switch for a marks-based subject (one value per subject, used in every class)
function OralToggle({ value, onChange, small = false }: { value: boolean; onChange: (v: boolean) => void; small?: boolean }) {
  const btn = (yes: boolean) =>
    `${small ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm"} font-semibold border transition-colors ${value === yes ? (yes ? "bg-emerald-600 text-white border-emerald-600" : "bg-gray-600 text-white border-gray-600") : "border-gray-200 text-gray-600 hover:bg-gray-50"}`;
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-xs font-semibold text-gray-500">Oral:</span>
      <span className="flex">
        <button type="button" onClick={() => onChange(true)} className={`${btn(true)} rounded-l-lg`}>Yes</button>
        <button type="button" onClick={() => onChange(false)} className={`${btn(false)} rounded-r-lg border-l-0`}>No</button>
      </span>
    </span>
  );
}

function SubjectsSection({ restrictToClasses, readOnly = false }: { restrictToClasses?: string[]; readOnly?: boolean }) {
  const { subjectsByClass, gradeSubjectsByClass,
          addSubjectWithConfig, removeSubject,
          masterSubjects, addMasterSubject, removeMasterSubject, updateMasterSubject,
          classList: fullClassList } = useSchoolData();

  const classList = restrictToClasses && restrictToClasses.length > 0
    ? fullClassList.filter((c: ClassItem) => restrictToClasses.includes(c.id))
    : fullClassList;

  // view: 'class' = class-wise management, 'manage' = master subjects screen
  const [view,          setView]          = useState<"class"|"manage">("class");
  const [selClass,      setSelClass]      = useState(() => restrictToClasses && restrictToClasses.length > 0 ? restrictToClasses[0] : "");
  const [showAdd,       setShowAdd]       = useState(false);
  const [newSubject,    setNewSubject]    = useState("");
  const [showAddForm,   setShowAddForm]   = useState(false);
  const [newMasterName, setNewMasterName] = useState("");
  const [newMasterType, setNewMasterType] = useState<MasterSubjectType>("marks");
  const [editingSubject,setEditingSubject]= useState<string|null>(null);
  const [editName,      setEditName]      = useState("");
  const [editType,      setEditType]      = useState<MasterSubjectType>("marks");
  const [newMasterOral, setNewMasterOral] = useState(false);
  const [editOral,      setEditOral]      = useState(false);
  const [expandedClass, setExpandedClass] = useState<string|null>(null);
  const [confirm,       setConfirm]       = useState<{msg:string;onOk:()=>void}|null>(null);
  const [addError,      setAddError]      = useState("");

  const defaultSubjects = masterSubjects.filter(s => s.isDefault);
  const customSubjects  = masterSubjects.filter(s => !s.isDefault);

  const classInfo  = classList.find((c: ClassItem) => c.id === selClass) ?? classList[0] ?? { id: selClass, name: selClass, sections: ["A"] };
  const subjects   = subjectsByClass[selClass] ?? [];
  const gradeSubjs = gradeSubjectsByClass[selClass] ?? [];
  const availableForClass = masterSubjects.filter(s => !subjects.includes(s.name));
  const selectedMaster    = masterSubjects.find(s => s.name === newSubject);

  const askConfirm = (msg: string, onOk: () => void) => setConfirm({ msg, onOk });

  const handleAddToClass = () => {
    if (!newSubject || !selectedMaster) return;
    askConfirm(
      `Add "${newSubject}" to ${classInfo.name}?`,
      () => { addSubjectWithConfig(selClass, newSubject, 100, selectedMaster.type === "grade"); setNewSubject(""); setShowAdd(false); }
    );
  };

  const handleRemoveFromClass = (sub: string) => {
    askConfirm(
      `Remove "${sub}" from ${classInfo.name}? This cannot be undone.`,
      () => removeSubject(selClass, sub)
    );
  };

  const handleAddMaster = () => {
    const name = newMasterName.trim();
    if (!name) return;
    const nameLower = name.toLowerCase();
    const isDuplicate = masterSubjects.some(s => s.name.toLowerCase() === nameLower);
    if (isDuplicate) { setAddError(`"${name}" already exists in the subject list.`); return; }
    setAddError("");
    askConfirm(
      `Add "${name}" as a ${newMasterType === "grade" ? "Grade-based" : "Marks-based"} subject?`,
      () => { addMasterSubject(name, newMasterType, newMasterOral); setNewMasterName(""); setNewMasterType("marks"); setNewMasterOral(false); setShowAddForm(false); }
    );
  };

  const handleRemoveMaster = (name: string) => {
    askConfirm(
      `Delete "${name}" from the subject list? It will also be removed from all classes.`,
      () => removeMasterSubject(name)
    );
  };

  const startEdit = (sub: MasterSubject) => {
    setEditingSubject(sub.name); setEditName(sub.name); setEditType(sub.type); setEditOral(!!sub.hasOral);
  };

  const handleSaveEdit = () => {
    if (!editingSubject || !editName.trim()) return;
    askConfirm(
      `Save changes to "${editingSubject}"?`,
      () => { updateMasterSubject(editingSubject, editName.trim(), editType, editOral); setEditingSubject(null); }
    );
  };

  // ── Manage Subjects screen ─────────────────────────────────────────────────
  if (view === "manage" && !readOnly) return (
    <>
      {confirm && <ConfirmDialog msg={confirm.msg} onOk={() => { confirm.onOk(); setConfirm(null); }} onCancel={() => setConfirm(null)} />}
      <div className="space-y-5">
        <div className="bg-white rounded-2xl shadow-sm border border-indigo-100 p-5">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
            <div className="flex items-center gap-3">
              <button onClick={() => { setView("class"); setShowAddForm(false); setEditingSubject(null); }}
                className="flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors">
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <div>
                <h3 className="font-black text-gray-800">All Available Subjects</h3>
                <p className="text-xs text-gray-400 mt-0.5">{masterSubjects.length} subjects ({defaultSubjects.length} default · {customSubjects.length} custom)</p>
              </div>
            </div>
            <button onClick={() => { setShowAddForm(v => !v); setEditingSubject(null); }}
              className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors">
              <Plus className="w-4 h-4" /> Add New Subject
            </button>
          </div>

          {showAddForm && (
            <div className="mb-5 bg-indigo-50 border border-indigo-200 rounded-xl p-4 space-y-3">
              <input type="text" value={newMasterName}
                onChange={e => { setNewMasterName(e.target.value); setAddError(""); }}
                placeholder="Subject name (e.g. Computer Science)"
                onKeyDown={e => e.key === "Enter" && handleAddMaster()}
                className={`w-full px-3 py-2 border-2 rounded-lg text-sm focus:outline-none ${addError ? "border-red-400 focus:border-red-400" : "border-indigo-200 focus:border-indigo-400"}`} />
              {addError && <p className="text-xs text-red-600">{addError}</p>}
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-semibold text-gray-500">Type:</span>
                <button type="button" onClick={() => setNewMasterType("marks")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${newMasterType === "marks" ? "bg-blue-600 text-white border-blue-600" : "border-gray-200 text-gray-600 hover:bg-blue-50"}`}>
                  <Hash className="w-3.5 h-3.5" /> Marks-based
                </button>
                <button type="button" onClick={() => setNewMasterType("grade")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${newMasterType === "grade" ? "bg-purple-600 text-white border-purple-600" : "border-gray-200 text-gray-600 hover:bg-purple-50"}`}>
                  <Award className="w-3.5 h-3.5" /> Grade-based
                </button>
                {newMasterType === "marks" && <OralToggle value={newMasterOral} onChange={setNewMasterOral} />}
                <button onClick={handleAddMaster} className="ml-auto flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700">
                  <Check className="w-4 h-4" /> Add
                </button>
              </div>
            </div>
          )}

          {/* Subject list as rows */}
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            {/* Header row */}
            <div className="grid grid-cols-[1fr_auto_auto_auto] bg-gray-50 border-b border-gray-100 px-4 py-2.5 text-xs font-bold text-gray-400 uppercase tracking-wide">
              <span>Subject Name</span>
              <span className="w-24 text-center">Type</span>
              <span className="w-10 text-center">Edit</span>
              <span className="w-10 text-center">Del</span>
            </div>

            {/* ── Default subjects (locked) ── */}
            <div className="px-4 py-1.5 bg-gray-50 border-b border-gray-200">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="w-3 h-3" /> Default Subjects
              </span>
            </div>
            {defaultSubjects.map((sub, idx) => (
              <div key={sub.name}>
                {editingSubject === sub.name ? (
                  <div className="px-4 py-3 bg-indigo-50 border-b border-indigo-100 space-y-2">
                    <input type="text" value={editName} onChange={e => setEditName(e.target.value)}
                      className="w-full px-3 py-1.5 border-2 border-indigo-200 rounded-lg text-sm focus:outline-none focus:border-indigo-400" />
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs font-semibold text-gray-500">Type:</span>
                      <button type="button" onClick={() => setEditType("marks")}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${editType === "marks" ? "bg-blue-600 text-white border-blue-600" : "border-gray-200 text-gray-600 hover:bg-blue-50"}`}>
                        <Hash className="w-3 h-3" /> Marks
                      </button>
                      <button type="button" onClick={() => setEditType("grade")}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${editType === "grade" ? "bg-purple-600 text-white border-purple-600" : "border-gray-200 text-gray-600 hover:bg-purple-50"}`}>
                        <Award className="w-3 h-3" /> Grade
                      </button>
                      {editType === "marks" && <OralToggle value={editOral} onChange={setEditOral} small />}
                      <div className="ml-auto flex gap-2">
                        <button onClick={handleSaveEdit} className="flex items-center gap-1 px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700">
                          <Check className="w-3 h-3" /> Save
                        </button>
                        <button onClick={() => setEditingSubject(null)} className="flex items-center gap-1 px-3 py-1 border border-gray-200 text-gray-600 rounded-lg text-xs font-semibold hover:bg-gray-50">
                          <X className="w-3 h-3" /> Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={`grid grid-cols-[1fr_auto_auto_auto] items-center px-4 py-3 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50/50"} border-b border-gray-100 last:border-0`}>
                    <span className="text-sm font-semibold text-gray-600 flex items-center gap-2">
                      {sub.name}
                      <span className="text-xs font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-md">Default</span>
                      {sub.hasOral && <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-md">Oral</span>}
                    </span>
                    <span className="w-24 text-center">
                      {sub.type === "grade" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                          <Award className="w-3 h-3" /> Grade
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                          <Hash className="w-3 h-3" /> Marks
                        </span>
                      )}
                    </span>
                    <button onClick={() => startEdit(sub)} className="w-10 flex justify-center text-gray-400 hover:text-indigo-600 transition-colors p-1 rounded-lg hover:bg-indigo-50">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-10 flex justify-center"><Lock className="w-3.5 h-3.5 text-gray-300" /></span>
                  </div>
                )}
              </div>
            ))}

            {/* ── Custom subjects (editable) ── */}
            {customSubjects.length > 0 && (
              <div className="px-4 py-1.5 bg-gray-50 border-b border-gray-200 border-t border-t-gray-200">
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Custom Subjects</span>
              </div>
            )}
            {customSubjects.map((sub, idx) => (
              <div key={sub.name}>
                {editingSubject === sub.name ? (
                  <div className="px-4 py-3 bg-indigo-50 border-b border-indigo-100 space-y-2">
                    <input type="text" value={editName} onChange={e => setEditName(e.target.value)}
                      className="w-full px-3 py-1.5 border-2 border-indigo-200 rounded-lg text-sm focus:outline-none focus:border-indigo-400" />
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs font-semibold text-gray-500">Type:</span>
                      <button type="button" onClick={() => setEditType("marks")}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${editType === "marks" ? "bg-blue-600 text-white border-blue-600" : "border-gray-200 text-gray-600 hover:bg-blue-50"}`}>
                        <Hash className="w-3 h-3" /> Marks
                      </button>
                      <button type="button" onClick={() => setEditType("grade")}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${editType === "grade" ? "bg-purple-600 text-white border-purple-600" : "border-gray-200 text-gray-600 hover:bg-purple-50"}`}>
                        <Award className="w-3 h-3" /> Grade
                      </button>
                      {editType === "marks" && <OralToggle value={editOral} onChange={setEditOral} small />}
                      <div className="ml-auto flex gap-2">
                        <button onClick={handleSaveEdit} className="flex items-center gap-1 px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700">
                          <Check className="w-3 h-3" /> Save
                        </button>
                        <button onClick={() => setEditingSubject(null)} className="flex items-center gap-1 px-3 py-1 border border-gray-200 text-gray-600 rounded-lg text-xs font-semibold hover:bg-gray-50">
                          <X className="w-3 h-3" /> Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={`grid grid-cols-[1fr_auto_auto_auto] items-center px-4 py-3 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50/50"} border-b border-gray-100 last:border-0 hover:bg-indigo-50/30 transition-colors`}>
                    <span className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                      {sub.name}
                      {sub.hasOral && <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-md">Oral</span>}
                    </span>
                    <span className="w-24 text-center">
                      {sub.type === "grade" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                          <Award className="w-3 h-3" /> Grade
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                          <Hash className="w-3 h-3" /> Marks
                        </span>
                      )}
                    </span>
                    <button onClick={() => startEdit(sub)} className="w-10 flex justify-center text-gray-400 hover:text-indigo-600 transition-colors p-1 rounded-lg hover:bg-indigo-50">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleRemoveMaster(sub.name)} className="w-10 flex justify-center text-gray-400 hover:text-red-600 transition-colors p-1 rounded-lg hover:bg-red-50">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {customSubjects.length === 0 && (
              <p className="text-gray-400 text-sm py-5 text-center">No custom subjects added yet.</p>
            )}
          </div>
        </div>
      </div>
    </>
  );

  // ── Class-wise view ────────────────────────────────────────────────────────
  return (
    <>
      {confirm && <ConfirmDialog msg={confirm.msg} onOk={() => { confirm.onOk(); setConfirm(null); }} onCancel={() => setConfirm(null)} />}
      <div className="space-y-5">
        {/* Header card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-start justify-between flex-wrap gap-3 mb-4">
            <div>
              <h3 className="font-black text-gray-800">Class-wise Subject Management</h3>
              <p className="text-xs text-gray-400 mt-0.5">Assign subjects from the master list to a specific class</p>
            </div>
            {!readOnly && (
              <div className="flex items-center gap-2">
                <button onClick={() => { setView("manage"); setShowAdd(false); setNewSubject(""); }}
                  className="flex items-center gap-2 border border-indigo-300 text-indigo-700 px-4 py-2 rounded-xl text-sm font-semibold hover:bg-indigo-50 transition-colors">
                  <BookOpen className="w-4 h-4" /> Manage Subjects
                </button>
                <button onClick={() => { setShowAdd(v => !v); setNewSubject(""); }}
                  className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-blue-700 transition-colors">
                  <Plus className="w-4 h-4" /> Add Subject
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative">
              <School className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <select value={selClass} onChange={e => { setSelClass(e.target.value); setNewSubject(""); setShowAdd(false); }}
                className="pl-9 pr-8 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:border-blue-400 bg-white">
                <option value="">— Select Class —</option>
                {classList.map((c: ClassItem) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <span className="text-sm text-gray-500">{subjects.length} subject{subjects.length !== 1 ? "s" : ""} · {gradeSubjs.length} grade-based</span>
          </div>

          {showAdd && !readOnly && (
            <div className="mt-4 bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3">
              {availableForClass.length === 0 ? (
                <p className="text-sm text-center py-1 text-blue-700">
                  All subjects are already assigned to {classInfo.name}.{" "}
                  <button onClick={() => setView("manage")} className="font-semibold underline hover:text-indigo-700">Add more in Manage Subjects</button>
                </p>
              ) : (
                <>
                  <select value={newSubject} onChange={e => setNewSubject(e.target.value)}
                    className="w-full px-3 py-2 border-2 border-blue-200 rounded-lg text-sm focus:outline-none focus:border-blue-400 bg-white">
                    <option value="">— Select a subject to add —</option>
                    {availableForClass.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
                  </select>
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    {selectedMaster ? (
                      selectedMaster.type === "grade" ? (
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-3 py-1.5 rounded-lg">
                          <Award className="w-3.5 h-3.5" /> Grade-based (A+/A/B+/B/C)
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-blue-700 bg-blue-100 border border-blue-200 px-3 py-1.5 rounded-lg">
                          <Hash className="w-3.5 h-3.5" /> Marks-based
                        </span>
                      )
                    ) : <span />}
                    <button onClick={handleAddToClass} disabled={!newSubject}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${newSubject ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-gray-200 text-gray-400 cursor-not-allowed"}`}>
                      <Check className="w-4 h-4" /> Add
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Subject list for selected class — view only */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h4 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-500" />{selClass ? `${classInfo.name} — Subjects` : "Subjects"}
          </h4>
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            {!selClass ? (
              <p className="text-gray-400 text-sm text-center py-8">Select a class above to view its subjects.</p>
            ) : subjects.length === 0 ? (
              <p className="text-gray-400 text-sm text-center py-8">No subjects assigned. Use "Add Subject" above.</p>
            ) : (
              <>
                <div className={`grid ${readOnly ? "grid-cols-[1fr_auto]" : "grid-cols-[1fr_auto_auto]"} bg-gray-50 border-b border-gray-100 px-4 py-2 text-xs font-bold text-gray-400 uppercase tracking-wide`}>
                  <span>Subject</span>
                  <span className="w-20 text-center">Type</span>
                  {!readOnly && <span className="w-10 text-center">Del</span>}
                </div>
                {subjects.map((sub, idx) => {
                  const isGrade = gradeSubjs.includes(sub);
                  return (
                    <div key={sub} className={`grid ${readOnly ? "grid-cols-[1fr_auto]" : "grid-cols-[1fr_auto_auto]"} items-center px-4 py-3 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50/50"} border-b border-gray-100 last:border-0`}>
                      <span className={`text-sm font-semibold ${isGrade ? "text-purple-800" : "text-blue-800"}`}>{sub}</span>
                      <span className="w-20 text-center">
                        {isGrade ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                            <Award className="w-3 h-3" /> Grade
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                            <Hash className="w-3 h-3" /> Marks
                          </span>
                        )}
                      </span>
                      {!readOnly && (
                        <button onClick={() => handleRemoveFromClass(sub)} className="w-10 flex justify-center text-gray-400 hover:text-red-600 transition-colors p-1 rounded-lg hover:bg-red-50">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>

        {/* All Classes overview — click to expand inline below */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h4 className="font-semibold text-gray-700 mb-4">All Classes — Subject Overview</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {classList.map((cls: ClassItem) => {
              const subs  = subjectsByClass[cls.id] ?? [];
              const gSubs = gradeSubjectsByClass[cls.id] ?? [];
              const isExpanded = expandedClass === cls.id;
              return (
                <div key={cls.id} className={`border rounded-xl transition-colors ${isExpanded ? "border-blue-300 shadow-sm" : "border-gray-100 hover:border-blue-200"}`}>
                  {/* Card header — click to expand */}
                  <div className="p-3 cursor-pointer flex items-start justify-between gap-2"
                    onClick={() => setExpandedClass(v => v === cls.id ? null : cls.id)}>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-800 text-sm">
                        {cls.name}
                        {gSubs.length > 0 && <span className="ml-2 text-[10px] text-purple-600 font-semibold">+{gSubs.length} grade</span>}
                      </p>
                      {!isExpanded && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {subs.slice(0, 3).map(s => (
                            <span key={s} className={`text-xs px-2 py-0.5 rounded-md ${gSubs.includes(s) ? "bg-purple-100 text-purple-600" : "bg-gray-100 text-gray-600"}`}>{s}</span>
                          ))}
                          {subs.length > 3 && <span className="text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded-md">+{subs.length - 3} more</span>}
                        </div>
                      )}
                    </div>
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" /> : <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" />}
                  </div>
                  {/* Expanded subject list — below the header */}
                  {isExpanded && (
                    <div className="border-t border-blue-100 divide-y divide-gray-50">
                      {subs.length === 0 ? (
                        <p className="text-xs text-gray-400 px-3 py-3 text-center">No subjects assigned</p>
                      ) : subs.map(s => {
                        const isGr = gSubs.includes(s);
                        return (
                          <div key={s} className="flex items-center justify-between px-3 py-2">
                            <span className={`text-xs font-semibold ${isGr ? "text-purple-700" : "text-gray-700"}`}>{s}</span>
                            {isGr ? (
                              <span className="text-[10px] font-bold text-purple-600 bg-purple-100 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                                <Award className="w-2.5 h-2.5" /> Grade
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-blue-600 bg-blue-100 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                                <Hash className="w-2.5 h-2.5" /> Marks
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

// ── Classes & Sections Section ─────────────────────────────────────────────────
const SECTION_LETTER_OPTIONS = ["A","B","C","D","E","F","G","H"];

// Dropdown of unused section letters + an "Other…" escape hatch for non-letter
// section names (e.g. the BBS class's one section is literally named "BBS").
// Keyed by `existing.length` at the call site so it remounts (and resets its
// picked value) whenever a section is added or removed, instead of needing a
// useEffect to keep an otherwise-stale `pick` in sync.
function SectionPicker({ existing, onAdd, busy }: { existing: string[]; onAdd: (section: string) => void; busy?: boolean }) {
  const available = SECTION_LETTER_OPTIONS.filter(l => !existing.includes(l));
  const [pick, setPick] = useState(available[0] ?? "__other__");
  const [customValue, setCustomValue] = useState("");
  const isOther = pick === "__other__";

  const handleAdd = () => {
    const value = (isOther ? customValue : pick).trim();
    if (!value || existing.includes(value)) return;
    onAdd(value);
    setCustomValue("");
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <select value={pick} onChange={e => setPick(e.target.value)}
        className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
        {available.map(l => <option key={l} value={l}>{l}</option>)}
        <option value="__other__">Other…</option>
      </select>
      {isOther && (
        <input type="text" value={customValue} onChange={e => setCustomValue(e.target.value)}
          placeholder="Section name" autoFocus
          className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm w-28 focus:outline-none focus:ring-2 focus:ring-indigo-400" />
      )}
      <button type="button" onClick={handleAdd} disabled={busy || (isOther && !customValue.trim())}
        className="flex items-center gap-1 px-2.5 py-1.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-700 rounded-lg text-xs font-semibold disabled:opacity-50 transition-colors">
        <Plus className="w-3.5 h-3.5" /> Add Section
      </button>
    </div>
  );
}

function ClassesSection({ readOnly = false }: { readOnly?: boolean }) {
  const { classList, students, addClass, updateClass, removeClass } = useSchoolData();

  const [showAdd,   setShowAdd]   = useState(false);
  const [newName,   setNewName]   = useState("");
  const [newSections, setNewSections] = useState<string[]>(["A", "B"]);
  const [addError,  setAddError]  = useState("");
  const [busy,      setBusy]      = useState(false);

  const [editingId, setEditingId] = useState<string|null>(null);
  const [editName,  setEditName]  = useState("");
  const [editError, setEditError] = useState("");

  const [confirm, setConfirm] = useState<{msg:string;onOk:()=>void}|null>(null);
  const [rowError, setRowError] = useState<Record<string,string>>({});

  const studentCount = (classId: string, section?: string) =>
    students.filter((s: Student) => s.class === classId && (section === undefined || s.section === section)).length;

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name) { setAddError("Class name is required."); return; }
    if (newSections.length === 0) { setAddError("At least one section is required."); return; }
    setAddError(""); setBusy(true);
    try {
      await addClass(name, newSections);
      setNewName(""); setNewSections(["A", "B"]); setShowAdd(false);
    } catch (e: any) {
      setAddError(e.message || "Failed to add class.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (cls: ClassItem) => {
    setEditingId(cls.id); setEditName(cls.name); setEditError("");
  };

  const handleSaveName = async () => {
    if (!editingId) return;
    const cls = classList.find((c: ClassItem) => c.id === editingId);
    const name = editName.trim();
    if (!name) { setEditError("Class name is required."); return; }
    setEditError(""); setBusy(true);
    try {
      await updateClass(editingId, name, cls?.sections ?? []);
      setEditingId(null);
    } catch (e: any) {
      setEditError(e.message || "Failed to save changes.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddSection = async (cls: ClassItem, section: string) => {
    setRowError(prev => { const n = { ...prev }; delete n[cls.id]; return n; });
    setBusy(true);
    try {
      await updateClass(cls.id, cls.name, [...cls.sections, section]);
    } catch (e: any) {
      setRowError(prev => ({ ...prev, [cls.id]: e.message || "Failed to add section." }));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveSection = (cls: ClassItem, section: string) => {
    if (cls.sections.length <= 1) {
      setRowError(prev => ({ ...prev, [cls.id]: "A class needs at least one section — add another before removing this one." }));
      return;
    }
    setRowError(prev => { const n = { ...prev }; delete n[cls.id]; return n; });
    setConfirm({
      msg: `Remove section "${section}" from "${cls.name}"?`,
      onOk: async () => {
        setConfirm(null);
        try {
          await updateClass(cls.id, cls.name, cls.sections.filter(s => s !== section));
        } catch (e: any) {
          setRowError(prev => ({ ...prev, [cls.id]: e.message || "Failed to remove section." }));
        }
      },
    });
  };

  const handleDelete = (cls: ClassItem) => {
    setRowError(prev => { const n = { ...prev }; delete n[cls.id]; return n; });
    setConfirm({
      msg: `Delete "${cls.name}"? This cannot be undone.`,
      onOk: async () => {
        setConfirm(null);
        try {
          await removeClass(cls.id);
        } catch (e: any) {
          setRowError(prev => ({ ...prev, [cls.id]: e.message || "Failed to delete class." }));
        }
      },
    });
  };

  return (
    <>
      {confirm && <ConfirmDialog msg={confirm.msg} onOk={confirm.onOk} onCancel={() => setConfirm(null)} />}
      <div className="bg-white rounded-2xl shadow-sm border border-indigo-100 p-5">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
          <div>
            <h3 className="font-black text-gray-800">Classes & Sections</h3>
            <p className="text-xs text-gray-400 mt-0.5">{classList.length} classes</p>
          </div>
          {!readOnly && (
            <button onClick={() => { setShowAdd(v => !v); setAddError(""); }}
              className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors">
              <Plus className="w-4 h-4" /> Add Class
            </button>
          )}
        </div>

        {!readOnly && showAdd && (
          <div className="mb-5 bg-indigo-50 border border-indigo-200 rounded-xl p-4 space-y-3">
            <input type="text" value={newName} onChange={e => setNewName(e.target.value)}
              placeholder="Class name (e.g. Navodaya)"
              className={`w-full px-3 py-2 border-2 rounded-lg text-sm focus:outline-none ${addError ? "border-red-400" : "border-indigo-200 focus:border-indigo-400"}`} />
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-1.5">Sections</p>
              <SectionPicker key={newSections.length} existing={newSections}
                onAdd={sec => setNewSections(prev => [...prev, sec])} />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {newSections.map(sec => (
                  <span key={sec} className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 bg-indigo-100 pl-2 pr-1 py-0.5 rounded-full">
                    {sec}
                    <button type="button" onClick={() => setNewSections(prev => prev.filter(s => s !== sec))}
                      className="p-0.5 hover:bg-indigo-200 rounded-full transition-colors">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
            {addError && <p className="text-xs text-red-600">{addError}</p>}
            <button onClick={handleAdd} disabled={busy}
              className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50">
              <Check className="w-4 h-4" /> {busy ? "Adding…" : "Add Class"}
            </button>
          </div>
        )}

        <div className="border border-gray-100 rounded-xl overflow-hidden">
          <div className="grid grid-cols-[1fr_2fr_auto_auto] bg-gray-50 border-b border-gray-100 px-4 py-2.5 text-xs font-bold text-gray-400 uppercase tracking-wide">
            <span>Class</span>
            <span>Sections</span>
            <span className="w-16 text-center">Students</span>
            {!readOnly && <span className="w-10 text-center">Del</span>}
          </div>

          {classList.map((cls: ClassItem, idx: number) => (
            <div key={cls.id} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50/50"}>
              <div className="grid grid-cols-[1fr_2fr_auto_auto] items-start px-4 py-3 border-b border-gray-100 last:border-0">
                <div>
                  {editingId === cls.id ? (
                    <div className="space-y-1.5">
                      <input type="text" value={editName} onChange={e => setEditName(e.target.value)} autoFocus
                        className="w-full px-2 py-1 border-2 border-indigo-200 rounded-lg text-sm focus:outline-none focus:border-indigo-400" />
                      {editError && <p className="text-xs text-red-600">{editError}</p>}
                      <div className="flex gap-1.5">
                        <button onClick={handleSaveName} disabled={busy} className="flex items-center gap-1 px-2 py-1 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50">
                          <Check className="w-3 h-3" /> Save
                        </button>
                        <button onClick={() => setEditingId(null)} className="flex items-center gap-1 px-2 py-1 border border-gray-200 text-gray-600 rounded-lg text-xs font-semibold hover:bg-gray-50">
                          <X className="w-3 h-3" /> Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
                      {cls.name}
                      {!readOnly && (
                        <button onClick={() => startEdit(cls)} className="p-1 text-gray-300 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  )}
                </div>
                <div>
                  {!readOnly && (
                    <SectionPicker key={cls.sections.length} existing={cls.sections} busy={busy}
                      onAdd={sec => handleAddSection(cls, sec)} />
                  )}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {cls.sections.map(sec => (
                      <span key={sec} className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 bg-indigo-100 pl-2 pr-1 py-0.5 rounded-full">
                        <Tag className="w-3 h-3" /> {sec} · {studentCount(cls.id, sec)}
                        {!readOnly && (
                          <button onClick={() => handleRemoveSection(cls, sec)}
                            className="p-0.5 hover:bg-indigo-200 rounded-full transition-colors" title={`Remove section ${sec}`}>
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
                <span className="w-16 text-center text-sm font-semibold text-gray-500 pt-0.5">{studentCount(cls.id)}</span>
                {!readOnly && (
                  <span className="w-10 flex justify-center pt-0.5">
                    <button onClick={() => handleDelete(cls)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
              </div>
              {rowError[cls.id] && (
                <p className="px-4 pb-3 text-xs text-red-600 -mt-2">{rowError[cls.id]}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// ── Student Photos Section ────────────────────────────────────────────────────
function PostersSection({ schoolFilter, restrictToClasses }: { schoolFilter?: string; restrictToClasses?: string[] }) {
  const { students, classList: fullClassList } = useSchoolData();
  const classList = restrictToClasses && restrictToClasses.length > 0
    ? fullClassList.filter((c: ClassItem) => restrictToClasses.includes(c.id))
    : fullClassList;
  const [photoClass, setPhotoClass] = useState(() => restrictToClasses && restrictToClasses.length > 0 ? restrictToClasses[0] : "1");
  const [photoSection, setPhotoSection] = useState("A");
  const [photoSearch, setPhotoSearch] = useState("");

  // Photo upload: one shared hidden input for per-card uploads, plus a refresh
  // key per student so PersonAvatar refetches immediately after a replace
  // (photos are looked up by student_id on disk — no DB field to update).
  const cardFileInputRef = useRef<HTMLInputElement>(null);
  const [pendingCardStudentId, setPendingCardStudentId] = useState<string|null>(null);
  const [photoRefreshKeys, setPhotoRefreshKeys] = useState<Record<string, number>>({});
  const [uploadingStudentId, setUploadingStudentId] = useState<string|null>(null);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);

  const uploadStudentPhoto = async (studentId: string, file: File) => {
    setUploadingStudentId(studentId);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/people/photo/${studentId}`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setPhotoRefreshKeys(prev => ({ ...prev, [studentId]: (prev[studentId] || 0) + 1 }));
      notifyPhotoUploaded(studentId);
      return true;
    } catch {
      return false;
    } finally {
      setUploadingStudentId(null);
    }
  };

  const handleCardUploadClick = (studentId?: string) => {
    if (!studentId) return;
    setPendingCardStudentId(studentId);
    cardFileInputRef.current?.click();
  };
  const handleCardFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const studentId = pendingCardStudentId;
    setPendingCardStudentId(null);
    if (!file || !studentId) return;
    await uploadStudentPhoto(studentId, file);
  };

  const FALLBACK_CLS = { id: "1", name: "Class 1", sections: ["A"] };
  const classInfo   = classList.find((c: ClassItem)=>c.id===photoClass)   ?? classList[0] ?? FALLBACK_CLS;

  const photoStudents = useMemo(()=>{
    let list = students;
    if(schoolFilter) list=list.filter(s=>(s.school||SCHOOL.shortName)===schoolFilter);
    list=list.filter(s=>s.class===photoClass&&s.section===photoSection);
    if(photoSearch.trim()) list=list.filter(s=>s.name.toLowerCase().includes(photoSearch.toLowerCase()));
    return list;
  },[students,schoolFilter,photoClass,photoSection,photoSearch]);

  return (
    <div className="space-y-5">
      <div className="space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
              <div><h3 className="font-black text-gray-800">Student Photos</h3><p className="text-xs text-gray-400">{photoStudents.length} student{photoStudents.length!==1?"s":""} · upload or view photos</p></div>
              <button onClick={()=>setShowBulkUploadModal(true)} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-blue-700"><Upload className="w-4 h-4" /> Upload Photos</button>
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input value={photoSearch} onChange={e=>setPhotoSearch(e.target.value)} placeholder="Search student…" className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none w-48" /></div>
              <select value={photoClass} onChange={e=>{setPhotoClass(e.target.value);setPhotoSection(classList.find((c: ClassItem)=>c.id===e.target.value)?.sections[0]??"A");}} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
                {classList.map((c: ClassItem)=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <select value={photoSection} onChange={e=>setPhotoSection(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
                {classInfo.sections.map(s=><option key={s} value={s}>{s}</option>)}</select>
            </div>
          </div>
          <input ref={cardFileInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleCardFileChange} />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {photoStudents.slice(0,60).map(student=>(
              <div key={student.id} className="bg-white rounded-xl border border-gray-100 p-3 text-center hover:border-blue-300 hover:shadow-md transition-all group">
                <button type="button" onClick={()=>handleCardUploadClick(student.studentId)} disabled={!student.studentId || uploadingStudentId===student.studentId} className="mb-2 mx-auto block disabled:opacity-60">
                  <PersonAvatar personId={student.studentId} name={student.name} gender={student.gender} size="md" refreshKey={photoRefreshKeys[student.studentId||""]} />
                </button>
                <p className="text-xs font-semibold text-gray-800 truncate">{student.name}</p>
                <p className="text-[10px] text-gray-400">Cls {student.class}–{student.section}</p>
                <button type="button" onClick={()=>handleCardUploadClick(student.studentId)} disabled={!student.studentId || uploadingStudentId===student.studentId}
                  className="mt-1.5 text-[10px] text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 mx-auto disabled:opacity-60">
                  <Upload className="w-3 h-3" /> {uploadingStudentId===student.studentId ? "Uploading…" : "Upload"}
                </button>
              </div>
            ))}
            {photoStudents.length===0&&<div className="col-span-full text-center py-12 text-gray-400"><User className="w-10 h-10 mx-auto mb-2 opacity-30" /><p className="text-sm">No students found</p></div>}
          </div>
          {photoStudents.length>60&&<p className="text-center text-xs text-gray-400">Showing 60 of {photoStudents.length}</p>}
        </div>

      {showBulkUploadModal && (
        <UploadStudentPhotoModal
          students={students}
          uploading={uploadingStudentId}
          onUpload={uploadStudentPhoto}
          onClose={()=>setShowBulkUploadModal(false)}
        />
      )}
    </div>
  );
}

// ── Upload Student Photo modal (header "Upload Photos" button on the Student Photos tab) ──
function UploadStudentPhotoModal({ students, uploading, onUpload, onClose }: {
  students: Student[];
  uploading: string|null;
  onUpload: (studentId: string, file: File) => Promise<boolean>;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Student|null>(null);
  const [file, setFile] = useState<File|null>(null);
  const [preview, setPreview] = useState<string|null>(null);
  const [message, setMessage] = useState<string|null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    if (!search.trim()) return [];
    const q = search.toLowerCase();
    return students.filter(s => s.name.toLowerCase().includes(q) || s.rollNo?.toLowerCase().includes(q)).slice(0, 8);
  }, [students, search]);

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const handleUpload = async () => {
    if (!selected?.studentId || !file) return;
    const ok = await onUpload(selected.studentId, file);
    setMessage(ok ? "Photo uploaded successfully." : "Upload failed — please try again (JPEG/PNG, max 5MB).");
    if (ok) { setFile(null); setPreview(null); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-black text-gray-800">Upload Student Photo</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1.5">Student</label>
          {selected ? (
            <div className="flex items-center gap-3 border border-gray-200 rounded-lg px-3 py-2">
              <PersonAvatar personId={selected.studentId} name={selected.name} gender={selected.gender} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-800 truncate">{selected.name}</p>
                <p className="text-xs text-gray-400">Cls {selected.class}–{selected.section} · {selected.rollNo}</p>
              </div>
              <button onClick={()=>{setSelected(null);setFile(null);setPreview(null);setMessage(null);}} className="text-xs text-blue-600 hover:text-blue-800 font-semibold">Change</button>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name or roll no…"
                className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
              {matches.length > 0 && (
                <div className="mt-1 border border-gray-100 rounded-lg shadow-sm max-h-48 overflow-y-auto">
                  {matches.map(s => (
                    <button key={s.id} onClick={()=>{setSelected(s);setSearch("");}}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-blue-50 transition-colors">
                      <PersonAvatar personId={s.studentId} name={s.name} gender={s.gender} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-800 truncate">{s.name}</p>
                        <p className="text-xs text-gray-400">Cls {s.class}–{s.section} · {s.rollNo}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {selected && (
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1.5">Photo</label>
            <div className="flex items-center gap-3">
              {preview && <img src={preview} alt="Preview" className="w-14 h-14 rounded-lg object-cover" />}
              <button onClick={()=>fileInputRef.current?.click()}
                className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                <Upload className="w-3.5 h-3.5" />{preview ? "Choose Different File" : "Choose File"}
              </button>
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleFilePicked} />
            </div>
          </div>
        )}

        {message && (
          <div className={`text-xs px-3 py-2 rounded-lg ${message.startsWith("Photo uploaded") ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"}`}>{message}</div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50 rounded-lg">Close</button>
          <button onClick={handleUpload} disabled={!selected || !file || uploading===selected?.studentId}
            className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
            {uploading && uploading===selected?.studentId ? "Uploading…" : "Upload"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export function AcademicsManagement({ schoolFilter, restrictToClasses, readOnly = false }: { schoolFilter?: string; restrictToClasses?: string[]; readOnly?: boolean }) {
  const [activeSection, setActiveSection] = useState<AcadSection>("subjects");
  return (
    <div className="space-y-5">
      {/* Section Tabs */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-1.5 flex gap-1 overflow-x-auto">
        {SECTIONS.filter(sec=>!(readOnly&&sec.id==="classes")).map(sec=>{
          const Icon=sec.icon; const active=activeSection===sec.id;
          return(
            <button key={sec.id} onClick={()=>setActiveSection(sec.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${active?"bg-[#0f1e3d] text-white shadow-sm":"text-gray-500 hover:bg-gray-50 hover:text-gray-800"}`}>
              <Icon className={`w-4 h-4 ${active?"text-white":sec.color}`} />{sec.label}
            </button>
          );
        })}
      </div>
      {activeSection==="subjects"&&<SubjectsSection restrictToClasses={restrictToClasses} readOnly={readOnly} />}
      {activeSection==="classes"&&<ClassesSection readOnly={readOnly} />}
      {activeSection==="posters"&&<PostersSection schoolFilter={schoolFilter} restrictToClasses={restrictToClasses} />}
    </div>
  );
}
