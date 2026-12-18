"use client";
import { fmtLocalDateTime } from "@/lib/timestamps";
import { useState, useMemo, useRef, useEffect, type FormEvent } from "react";
import { schoolDate } from "@/config/school.config";
import {
  Plus, Edit, Trash2, Search, History, ChevronDown, ChevronUp,
  Clock, Eye, ArrowLeft, BookOpen, IndianRupee, Phone, School, KeyRound, Copy, Check, Upload, FileText,
} from "lucide-react";
import { useSchoolData, Teacher, ClassItem } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { copyToClipboard } from "@/lib/utils";
import PersonAvatar, { notifyPhotoUploaded } from "@/components/shared/PersonAvatar";
import ClassSectionDropdown from "@/components/shared/ClassSectionDropdown";
import { TeacherLetterDialog } from "@/components/super-admin/TeacherLetterDialog";

type DropdownOption = { value: string; label: string };
function MultiSelectDropdown({ options, selected, onToggle, placeholder }: { options: DropdownOption[]; selected: string[]; onToggle: (v: string) => void; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);
  const selectedLabels = options.filter(o => selected.includes(o.value)).map(o => o.label);
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-left flex items-center justify-between focus:outline-none focus:ring-2 focus:ring-blue-400">
        <span className={selectedLabels.length ? "text-gray-800 truncate" : "text-gray-400"}>{selectedLabels.length ? selectedLabels.join(", ") : placeholder}</span>
        <ChevronDown className={`w-4 h-4 text-gray-400 flex-shrink-0 ml-2 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg py-1">
          {options.length === 0 && <p className="px-3 py-2 text-xs text-gray-400">No options found.</p>}
          {options.map(o => (
            <label key={o.value} className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-gray-50 cursor-pointer">
              <input type="checkbox" checked={selected.includes(o.value)} onChange={() => onToggle(o.value)} className="rounded border-gray-300 text-blue-600 focus:ring-blue-400" />
              {o.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** History stamps in the viewer's browser time (server stamps are UTC). */
const fmtTs = (ts: string) => fmtLocalDateTime(ts) || ts;

function TeacherDetailView({ teacher, onBack, onEdit, isSuperAdmin, onGeneratePassword, passwordBusy }: { teacher: Teacher; onBack: () => void; onEdit: (t: Teacher) => void; isSuperAdmin: boolean; onGeneratePassword: (t: Teacher) => void; passwordBusy: boolean }) {
  const { classList } = useSchoolData();
  const classLabel = (c: string) => classList.find((cl: ClassItem) => cl.id === c)?.name ?? c;
  const renderRow = (label: string, value: string|number) => (
    <div className="py-2.5 border-b border-gray-50 last:border-0"><p className="text-xs text-gray-400 mb-0.5">{label}</p><p className="text-sm font-semibold text-gray-800">{value||"—"}</p></div>
  );

  const [letterOpen, setLetterOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [photoUploading, setPhotoUploading] = useState(false);
  const handlePhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/people/photo/${teacher.teacherId}`, { method: "POST", body: form });
      if (res.ok) { setPhotoVersion(v => v + 1); notifyPhotoUploaded(teacher.teacherId); }
    } finally {
      setPhotoUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-gray-800"><ArrowLeft className="w-4 h-4" /> Back to Teachers</button>
      <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] rounded-2xl p-5 text-white flex items-center gap-4 flex-wrap">
        <div className="relative flex-shrink-0">
          <PersonAvatar personId={teacher.teacherId} name={teacher.name} size="md" refreshKey={photoVersion} />
          {isSuperAdmin && (
            <button
              type="button"
              disabled={photoUploading}
              onClick={() => photoInputRef.current?.click()}
              title="Change photo"
              className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-white text-[#0f1e3d] flex items-center justify-center shadow disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
          )}
          <input ref={photoInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handlePhotoPicked} />
        </div>
        <div className="flex-1">
          <h2 className="text-xl font-black">{teacher.name}</h2>
          <p className="text-blue-300 text-sm">{teacher.teacherId} · {teacher.subject}</p>
        </div>
        {(
          <button onClick={() => onGeneratePassword(teacher)} disabled={passwordBusy}
            className="flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-60">
            <KeyRound className="w-4 h-4" /> {passwordBusy ? "Working…" : teacher.hasLogin ? "Reset Password" : "Generate Password"}
          </button>
        )}
        {isSuperAdmin && (
          <button onClick={() => setLetterOpen(true)} className="flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-xl text-sm font-semibold"><FileText className="w-4 h-4" /> Service Letter</button>
        )}
        <button onClick={() => onEdit(teacher)} className="flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-xl text-sm font-semibold"><Edit className="w-4 h-4" /> Edit</button>
      </div>
      {letterOpen && isSuperAdmin && <TeacherLetterDialog teacher={teacher} onClose={() => setLetterOpen(false)} />}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2"><BookOpen className="w-3.5 h-3.5 text-blue-500" /> Academic Info</h3>
          {renderRow("Subject", teacher.subject)}
          {renderRow("Qualification", teacher.qualification)}
          {renderRow("Experience", `${teacher.experience} years`)}
          {renderRow("Joining Date", teacher.joiningDate)}
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-emerald-500" /> Contact</h3>
          {renderRow("Phone", teacher.phone)}
          {renderRow("Email", teacher.email||"—")}
          {renderRow("Address", teacher.address)}
        </div>
        {isSuperAdmin && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2"><IndianRupee className="w-3.5 h-3.5 text-rose-500" /> Salary</h3>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <p className="text-xs text-gray-400">Monthly</p>
              <p className="text-2xl font-black text-emerald-700">₹{teacher.salary.toLocaleString("en-IN")}</p>
              <p className="text-xs text-gray-400 mt-0.5">Annual: ₹{(teacher.salary*12).toLocaleString("en-IN")}</p>
            </div>
          </div>
        )}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2"><School className="w-3.5 h-3.5 text-indigo-500" /> Classes Teaching</h3>
          {teacher.classes.length > 0 ? (
            <div className="flex flex-wrap gap-2">{teacher.classes.map(c => <span key={c} className="bg-blue-100 text-blue-700 border border-blue-200 text-xs px-2.5 py-1 rounded-lg font-semibold">{classLabel(c)}</span>)}</div>
          ) : <p className="text-gray-400 text-sm">No classes assigned</p>}
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2">
            <Eye className="w-3.5 h-3.5 text-amber-500" /> Class Teacher For
          </h3>
          {(teacher.classTeacherFor||[]).length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {teacher.classTeacherFor.map(ct => (
                <span key={`${ct.classId}-${ct.section}`} className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs px-2.5 py-1.5 rounded-lg font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 flex-shrink-0"/>
                  {classLabel(ct.classId)} — Sec {ct.section}
                </span>
              ))}
            </div>
          ) : <p className="text-gray-400 text-sm">Not assigned as class teacher</p>}
        </div>
      </div>
      {isSuperAdmin && teacher.editHistory && teacher.editHistory.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2"><History className="w-3.5 h-3.5 text-amber-500" /> Edit History ({teacher.editHistory.length})</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {[...teacher.editHistory].reverse().map((entry,i) => (
              <div key={i} className="bg-blue-50 border border-blue-100 rounded-xl p-3">
                <div className="flex justify-between mb-1"><span className="text-xs font-semibold text-blue-700">{entry.editedBy}</span><span className="text-xs text-gray-400">{fmtTs(entry.timestamp)}</span></div>
                <p className="text-xs text-gray-700 bg-white rounded p-2 border border-blue-100">{entry.changes}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PasswordRevealModal({ username, password, onClose }: { username: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const handleCopy = async () => {
    const ok = await copyToClipboard(password);
    if (ok) {
      setCopyFailed(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } else {
      setCopyFailed(true);
      setTimeout(() => setCopyFailed(false), 2000);
    }
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] px-5 py-4 flex items-center gap-3 text-white">
          <KeyRound className="w-5 h-5" />
          <h3 className="font-black">Teacher Login Credentials</h3>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-gray-500">Share this password with the teacher now — it will not be shown again.</p>
          <div>
            <p className="text-xs text-gray-400 mb-1">Username</p>
            <p className="text-sm font-bold text-gray-800 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">{username}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400 mb-1">Password</p>
            <div className="flex items-center gap-2">
              <p className="flex-1 text-sm font-bold text-gray-800 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 tracking-wide">{password}</p>
              <button onClick={handleCopy} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-600 flex-shrink-0" title="Copy password">
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            {copyFailed && <p className="text-xs text-red-500 mt-1">Couldn't copy automatically — please select and copy the password manually.</p>}
          </div>
          <button onClick={onClose} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-sm font-semibold">Done</button>
        </div>
      </div>
    </div>
  );
}

function AddEditTeacherModal({ teacher, onClose, onSave, isSuperAdmin }: { teacher: Teacher|null; onClose: () => void; onSave: (data: Partial<Teacher>, orig: Teacher|null) => Promise<{ id: number; teacherId: string } | undefined | false>; isSuperAdmin: boolean }) {
  const { schools, classList, masterSubjects, teachers } = useSchoolData();
  const now = schoolDate();
  // For a new teacher, predict the next ID from the current max DB id (mirrors Student ID)
  const previewTeacherId = !teacher
    ? `TCH-${String(teachers.reduce((m, t) => Math.max(m, t.id), 0) + 1).padStart(5, "0")}`
    : null;
  // Legacy rows can have a populated `subject` display string but no rows yet in the
  // teacher_subjects join table (e.g. never backfilled) — fall back to splitting it so
  // the Edit form doesn't show an already-assigned teacher's subjects as empty.
  const resolvedSubjects = (t: Teacher|null) => (t?.subjects?.length ? t.subjects : (t?.subject ? t.subject.split(",").map(s=>s.trim()).filter(Boolean) : []));
  const [formData, setFormData] = useState<Partial<Teacher>>(teacher ? { ...teacher, subjects: resolvedSubjects(teacher) } : {
    teacherId:previewTeacherId||"", name:"", subject:"", subjects:[], qualification:"", experience:0, phone:"", email:"",
    joiningDate:now, salary:0, address:"", classes:[], classTeacherFor:[], school:schools[0]||"",
  });
  const [error, setError] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const markTouched = (f: string) => setTouched(t => (t[f] ? t : { ...t, [f]: true }));
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const fieldErrors: Record<string, string> = {
    name: !formData.name?.trim() ? "Required" : "",
    qualification: !formData.qualification?.trim() ? "Required" : "",
    phone: !/^\d{10}$/.test(formData.phone||"") ? "Enter a valid 10-digit phone number" : "",
    email: formData.email && !emailRe.test(formData.email) ? "Enter a valid email" : "",
    salary: isSuperAdmin && !((formData.salary||0) > 0) ? "Required" : "",
    address: !formData.address?.trim() ? "Required" : "",
  };
  const fieldCls = (f: string) => `w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 ${touched[f] && fieldErrors[f] ? "border-red-400 focus:ring-red-400" : "border-gray-200 focus:ring-blue-400"}`;
  const subjectOptions = useMemo(() => {
    const names = masterSubjects.map(s => s.name);
    for (const s of resolvedSubjects(teacher)) if (!names.includes(s)) names.push(s);
    return Array.from(new Set(names)).sort();
  }, [masterSubjects, teacher]);
  const toggleSubject = (s: string) => {
    const cur = formData.subjects||[];
    setFormData({...formData, subjects: cur.includes(s)?cur.filter(x=>x!==s):[...cur,s]});
  };

  // Photo is optional — can be attached now or added/replaced later from the teacher's profile.
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoFile, setPhotoFile] = useState<File|null>(null);
  const [photoPreview, setPhotoPreview] = useState<string|null>(null);
  const handlePhotoPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (Object.values(fieldErrors).some(Boolean)) {
      setTouched(t => ({ ...t, name:true, qualification:true, phone:true, email:true, salary:true, address:true }));
      setError("Please fix the highlighted fields.");
      return;
    }
    const subjects = formData.subjects||[];
    if (subjects.length === 0) { setError("Select at least one subject."); return; }
    const ctf = formData.classTeacherFor || [];
    const clash = teachers.some(t => t.id !== teacher?.id &&
      (t.classTeacherFor || []).some(a => ctf.some(b => a.classId === b.classId && a.section === b.section)));
    if (clash) { setError("Please change class, this class is already assigned to some teacher as class teacher."); return; }
    setError("");

    const result = await onSave({ ...formData, subject: subjects.join(", ") }, teacher);
    if (result === false) return; // user declined the confirm dialog — keep the modal open

    const targetTeacherId = teacher?.teacherId || result?.teacherId;
    if (photoFile && targetTeacherId) {
      const photoForm = new FormData();
      photoForm.append("file", photoFile);
      const photoRes = await fetch(`/api/people/photo/${targetTeacherId}`, { method: "POST", body: photoForm });
      if (!photoRes.ok) {
        setError("Teacher saved, but the photo upload failed. You can add it later from the teacher's profile.");
        return;
      }
      notifyPhotoUploaded(targetTeacherId);
    }
    onClose();
  };
  const toggle = (c: string) => {
    const cur = formData.classes||[];
    setFormData({...formData, classes: cur.includes(c)?cur.filter(x=>x!==c):[...cur,c]});
  };
  // A teacher can be the class teacher for multiple class+section combinations
  // (e.g. class teacher of both 4-A and 5-B) — toggle each pick in the array.
  // The clash check in submit() still guards the other direction: a given
  // class+section can only have one class teacher.
  const toggleCT = (classId: string, section: string) => {
    const cur = formData.classTeacherFor || [];
    const exists = cur.some(x => x.classId === classId && x.section === section);
    setFormData({ ...formData, classTeacherFor: exists ? cur.filter(x => !(x.classId === classId && x.section === section)) : [...cur, { classId, section }] });
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between rounded-t-2xl z-10">
          <h2 className="text-lg font-black text-gray-800">{teacher ? "Edit Teacher" : "Add New Teacher"}</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-500"><Plus className="w-5 h-5 rotate-45" /></button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Teacher ID *</label>
              <input type="text" value={teacher ? teacher.teacherId : (formData.teacherId||"")} readOnly className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-600 font-mono cursor-not-allowed" /></div>
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Photo</label>
              <div className="flex items-center gap-3">
                {photoPreview ? (
                  <img src={photoPreview} alt="Preview" className="w-12 h-12 rounded-full object-cover flex-shrink-0" />
                ) : (
                  <PersonAvatar personId={teacher?.teacherId} name={formData.name || "?"} size="sm" />
                )}
                <button type="button" onClick={()=>photoInputRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                  <Upload className="w-3.5 h-3.5" />{photoPreview || teacher?.teacherId ? "Replace" : "Upload"}
                </button>
                <input ref={photoInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handlePhotoPicked} />
              </div>
            </div>
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Full Name *</label>
              <input type="text" maxLength={50} value={formData.name||""} onChange={e=>setFormData({...formData,name:e.target.value.replace(/[^\p{L}\p{M}0-9 ]/gu,"").slice(0,50)})} onBlur={()=>markTouched("name")} required className={fieldCls("name")} />
              {touched.name && fieldErrors.name && <p className="text-xs text-red-600 mt-1">{fieldErrors.name}</p>}</div>
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Qualification *</label>
              <input type="text" maxLength={50} value={formData.qualification||""} onChange={e=>setFormData({...formData,qualification:e.target.value.replace(/[^\p{L}\p{M}0-9 .&-]/gu,"").slice(0,50)})} onBlur={()=>markTouched("qualification")} required className={fieldCls("qualification")} />
              {touched.qualification && fieldErrors.qualification && <p className="text-xs text-red-600 mt-1">{fieldErrors.qualification}</p>}</div>
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Phone *</label>
              <input type="tel" inputMode="numeric" maxLength={10} value={formData.phone||""} onChange={e=>setFormData({...formData,phone:e.target.value.replace(/\D/g,"").slice(0,10)})} onBlur={()=>markTouched("phone")} required className={fieldCls("phone")} />
              {touched.phone && fieldErrors.phone && <p className="text-xs text-red-600 mt-1">{fieldErrors.phone}</p>}</div>
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Email</label>
              <input type="email" maxLength={50} value={formData.email||""} onChange={e=>setFormData({...formData,email:e.target.value.slice(0,50)})} onBlur={()=>markTouched("email")} className={fieldCls("email")} />
              {touched.email && fieldErrors.email && <p className="text-xs text-red-600 mt-1">{fieldErrors.email}</p>}</div>
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Experience (yrs) *</label>
              <input type="number" min="0" max="100" value={formData.experience??0} onChange={e=>setFormData({...formData,experience:Math.min(100,Math.max(0,Math.floor(+e.target.value||0)))})} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" required /></div>
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Joining Date *</label>
              <input type="date" value={formData.joiningDate||""} onChange={e=>setFormData({...formData,joiningDate:e.target.value})} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" required /></div>
            {isSuperAdmin && (
              <div><label className="block text-xs font-semibold text-gray-600 mb-1">Monthly Salary (₹) *</label>
                <input type="text" inputMode="numeric" value={formData.salary??0} onChange={e=>setFormData({...formData,salary:Number(e.target.value.replace(/[^0-9]/g,"").slice(0,12))})} onBlur={()=>markTouched("salary")} className={fieldCls("salary")} />
                {touched.salary && fieldErrors.salary && <p className="text-xs text-red-600 mt-1">{fieldErrors.salary}</p>}</div>
            )}
          </div>
          <div><label className="block text-xs font-semibold text-gray-600 mb-1">Address *</label>
            <textarea value={formData.address||""} maxLength={250} onChange={e=>setFormData({...formData,address:e.target.value.slice(0,250)})} onBlur={()=>markTouched("address")} rows={2} className={`${fieldCls("address")} resize-none`} required />
            {touched.address && fieldErrors.address && <p className="text-xs text-red-600 mt-1">{fieldErrors.address}</p>}</div>
          <div><label className="block text-xs font-semibold text-gray-600 mb-1">Subjects *</label>
            <MultiSelectDropdown options={subjectOptions.map(s=>({value:s,label:s}))} selected={formData.subjects||[]} onToggle={toggleSubject} placeholder="Select subject(s)" /></div>
          <div><label className="block text-xs font-semibold text-gray-600 mb-1">Classes Teaching</label>
            <MultiSelectDropdown options={classList.map((cls: ClassItem)=>({value:cls.id,label:cls.name}))} selected={formData.classes||[]} onToggle={toggle} placeholder="Select class(es)" /></div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Class Teacher For <span className="text-gray-400 font-normal">(select one or more class + section)</span></label>
            <ClassSectionDropdown classList={classList} selected={formData.classTeacherFor||[]} onSelect={toggleCT} placeholder="Select class & section" />
          </div>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 font-semibold">{error}</div>}
          <div className="flex gap-3 justify-end pt-4 border-t">
            <button type="button" onClick={onClose} className="px-5 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700">{teacher?"Update":"Add Teacher"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function TeacherManagement() {
  const { teachers, addTeacher, updateTeacher, deleteTeacher, generateTeacherPassword, schools, currentUser } = useSchoolData();
  const isSuperAdmin = currentUser.role === "super_admin";
  const isAccountant = currentUser.role === "accountant";
  const confirm = useConfirm();
  const defaultSchoolName = schools[0] || "";
  const [showAddModal,    setShowAddModal]    = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher|null>(null);
  const [viewingTeacher,  setViewingTeacher]  = useState<Teacher|null>(null);
  const [searchTerm,      setSearchTerm]      = useState("");
  const [expandedHistory, setExpandedHistory] = useState<number|null>(null);
  const [passwordBusy,    setPasswordBusy]    = useState(false);
  const [revealedCreds,   setRevealedCreds]   = useState<{ username: string; password: string }|null>(null);

  const filtered = useMemo(() => teachers.filter(t => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return t.name.toLowerCase().includes(q) || t.teacherId.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q);
  }), [teachers, searchTerm]);

  const handleDelete = async (id: number) => { if (await confirm("Delete this teacher?", { danger: true, confirmLabel: "Delete" })) deleteTeacher(id); };

  const handleGeneratePassword = async (teacher: Teacher) => {
    const message = teacher.hasLogin
      ? `Reset ${teacher.name}'s password? Their current password will stop working immediately.`
      : `Generate a login password for ${teacher.name}?`;
    if (!(await confirm(message, teacher.hasLogin ? { danger: true, confirmLabel: "Reset" } : { confirmLabel: "Generate" }))) return;
    setPasswordBusy(true);
    try {
      const creds = await generateTeacherPassword(teacher.id);
      if (creds) setRevealedCreds(creds);
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleSave = async (formData: Partial<Teacher>, orig: Teacher|null) => {
    if (orig) {
      if (!(await confirm(`Save changes to ${orig.name}?`))) return false;
      const ch: string[] = [];
      if (formData.name !== orig.name) ch.push(`Name: "${orig.name}" → "${formData.name}"`);
      if (formData.subject !== orig.subject) ch.push(`Subject: "${orig.subject}" → "${formData.subject}"`);
      if (formData.salary !== orig.salary) ch.push(`Salary: ₹${orig.salary.toLocaleString()} → ₹${(formData.salary||0).toLocaleString()}`);
      await updateTeacher(orig.id, formData, ch.join("; ")||"Updated");
      return { id: orig.id, teacherId: orig.teacherId };
    } else {
      if (!(await confirm(`Add new teacher "${formData.name}"?`))) return false;
      return addTeacher({ ...formData, school: formData.school ?? defaultSchoolName } as any);
    }
  };

  if (viewingTeacher) {
    const latest = teachers.find(t=>t.id===viewingTeacher.id) ?? viewingTeacher;
    return (
      <>
        <TeacherDetailView teacher={latest} onBack={()=>setViewingTeacher(null)} onEdit={t=>{setViewingTeacher(null);setSelectedTeacher(t);}} isSuperAdmin={isSuperAdmin} onGeneratePassword={handleGeneratePassword} passwordBusy={passwordBusy} />
        {selectedTeacher && <AddEditTeacherModal teacher={selectedTeacher} onClose={()=>setSelectedTeacher(null)} onSave={handleSave} isSuperAdmin={isSuperAdmin} />}
        {revealedCreds && <PasswordRevealModal username={revealedCreds.username} password={revealedCreds.password} onClose={()=>setRevealedCreds(null)} />}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div>
            <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
              Teacher Management
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">{filtered.length} teacher(s)</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 min-w-[160px] md:flex-none">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="text" placeholder="Search name, ID, subject…" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full md:w-64 pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
            </div>
            {!isAccountant && <button onClick={()=>setShowAddModal(true)} className="flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-semibold flex-shrink-0 w-full sm:w-auto"><Plus className="w-4 h-4" /> Add Teacher</button>}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map(teacher => {
          return (
            <div key={teacher.id} onClick={()=>setViewingTeacher(teacher)} className="bg-white rounded-xl shadow-sm border border-gray-100 hover:shadow-md hover:border-blue-200 transition-all cursor-pointer group">
              <div className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <PersonAvatar personId={teacher.teacherId} name={teacher.name} size="sm" />
                    <div className="min-w-0">
                      <h3 className="font-bold text-gray-800 truncate group-hover:text-blue-700">{teacher.name}</h3>
                      <p className="text-xs text-blue-600 font-semibold">{teacher.teacherId}</p>
                    </div>
                  </div>
                  <div className="flex gap-1.5 flex-shrink-0 ml-2" onClick={e=>e.stopPropagation()}>
                    <button onClick={()=>setViewingTeacher(teacher)} className="text-blue-500 hover:text-blue-700 p-1.5 rounded-lg hover:bg-blue-50" title="View"><Eye className="w-4 h-4" /></button>
                    <button onClick={()=>setSelectedTeacher(teacher)} className="text-emerald-500 hover:text-emerald-700 p-1.5 rounded-lg hover:bg-emerald-50" title="Edit"><Edit className="w-4 h-4" /></button>
                    {!isAccountant && <button onClick={()=>handleDelete(teacher.id)} className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50" title="Delete"><Trash2 className="w-4 h-4" /></button>}
                  </div>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="grid grid-cols-2 gap-2">
                    <div><p className="text-xs text-gray-400">Subject</p><p className="font-semibold text-gray-700">{teacher.subject}</p></div>
                    <div><p className="text-xs text-gray-400">Experience</p><p className="font-semibold text-gray-700">{teacher.experience} yrs</p></div>
                  </div>
                  <div><p className="text-xs text-gray-400">Qualification</p><p className="font-semibold text-gray-700">{teacher.qualification}</p></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><p className="text-xs text-gray-400">Phone</p><p className="font-semibold text-gray-700">{teacher.phone}</p></div>
                    <div><p className="text-xs text-gray-400">Classes</p><p className="font-semibold text-gray-700 truncate">{teacher.classes.length>0?teacher.classes.join(", "):"—"}</p></div>
                  </div>
                  {isSuperAdmin && <div className="bg-green-50 border border-green-200 rounded-xl p-3"><p className="text-xs text-gray-500">Monthly Salary</p><p className="font-black text-green-700">₹{teacher.salary.toLocaleString("en-IN")}</p></div>}
                  <div className="text-xs text-gray-400 flex items-center gap-1"><Clock className="w-3 h-3" /> Added: {teacher.createdAt?.split("T")[0]??"—"}</div>
                </div>
              </div>
              {isSuperAdmin && teacher.editHistory && teacher.editHistory.length > 0 && (
                <div className="border-t border-gray-100">
                  <button onClick={e=>{e.stopPropagation();setExpandedHistory(expandedHistory===teacher.id?null:teacher.id);}} className="w-full flex items-center justify-between px-5 py-2.5 text-sm text-gray-600 hover:bg-gray-50">
                    <span className="flex items-center gap-2"><History className="w-3.5 h-3.5 text-blue-500" />Edit History ({teacher.editHistory.length})</span>
                    {expandedHistory===teacher.id?<ChevronUp className="w-4 h-4" />:<ChevronDown className="w-4 h-4" />}
                  </button>
                  {expandedHistory===teacher.id && (
                    <div className="px-5 pb-4 space-y-2">
                      {[...teacher.editHistory].reverse().map((entry,i) => (
                        <div key={i} className="bg-blue-50 border border-blue-100 rounded-lg p-3">
                          <div className="flex justify-between mb-1"><span className="text-xs font-semibold text-blue-700">{entry.editedBy}</span><span className="text-xs text-gray-400">{fmtTs(entry.timestamp)}</span></div>
                          <p className="text-xs text-gray-700 bg-white rounded p-2 border border-blue-100">{entry.changes}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-16 text-center"><p className="text-gray-400 text-sm">No teachers found.</p></div>}

      {(showAddModal || selectedTeacher) && (
        <AddEditTeacherModal teacher={selectedTeacher}
          onClose={()=>{setShowAddModal(false);setSelectedTeacher(null);}} onSave={handleSave} isSuperAdmin={isSuperAdmin} />
      )}
    </div>
  );
}
