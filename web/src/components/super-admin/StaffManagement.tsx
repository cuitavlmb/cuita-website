"use client";
import { useState, useMemo, useRef } from "react";
import { schoolDate } from "@/config/school.config";
import { Plus, Edit, Trash2, Search, X, UserRound, Eye, ArrowLeft, Phone, IndianRupee, Calendar, KeyRound, Copy, Check, Upload } from "lucide-react";
import { useSchoolData, Staff } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import { copyToClipboard } from "@/lib/utils";
import PersonAvatar, { notifyPhotoUploaded } from "@/components/shared/PersonAvatar";

const ROLE_COLOR: Record<string,string> = {
  Driver:"bg-blue-100 text-blue-700", Cleaner:"bg-teal-100 text-teal-700", Cook:"bg-orange-100 text-orange-700",
  Watchman:"bg-red-100 text-red-700", Peon:"bg-gray-100 text-gray-700",
  "Lab Assistant":"bg-purple-100 text-purple-700", Librarian:"bg-indigo-100 text-indigo-700",
  Accountant:"bg-emerald-100 text-emerald-700", Other:"bg-gray-100 text-gray-600",
};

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
          <h3 className="font-black">Accountant Login Credentials</h3>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-gray-500">Share this password with the accountant now — it will not be shown again.</p>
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

function StaffDetailView({ staff, onBack, onEdit, isSuperAdmin, onGeneratePassword, passwordBusy }: { staff: Staff; onBack: ()=>void; onEdit: (s: Staff)=>void; isSuperAdmin: boolean; onGeneratePassword: (s: Staff)=>void; passwordBusy: boolean }) {
  const renderRow = (label: string, value: string|number) => (
    <div className="py-2.5 border-b border-gray-50 last:border-0"><p className="text-xs text-gray-400 mb-0.5">{label}</p><p className="text-sm font-semibold text-gray-800">{value||"—"}</p></div>
  );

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
      const res = await fetch(`/api/people/photo/${staff.staffId}`, { method: "POST", body: form });
      if (res.ok) { setPhotoVersion(v => v + 1); notifyPhotoUploaded(staff.staffId); }
    } finally {
      setPhotoUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-gray-800"><ArrowLeft className="w-4 h-4" /> Back to Staff</button>
      <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] rounded-2xl p-5 text-white flex items-center gap-4 flex-wrap">
        <div className="relative flex-shrink-0">
          <PersonAvatar personId={staff.staffId} name={staff.name} size="md" refreshKey={photoVersion} />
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
          <h2 className="text-xl font-black">{staff.name}</h2>
          <p className="text-blue-300 text-sm">{staff.staffId} · {staff.role}</p>
        </div>
        {isSuperAdmin && staff.role === "Accountant" && (
          <button onClick={() => onGeneratePassword(staff)} disabled={passwordBusy}
            className="flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-60">
            <KeyRound className="w-4 h-4" /> {passwordBusy ? "Working…" : staff.hasLogin ? "Reset Password" : "Generate Password"}
          </button>
        )}
        <button onClick={()=>onEdit(staff)} className="flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-xl text-sm font-semibold"><Edit className="w-4 h-4" /> Edit</button>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2"><UserRound className="w-3.5 h-3.5 text-blue-500" /> Details</h3>
          {renderRow("Staff ID", staff.staffId)}
          {renderRow("Role", staff.role)}
          {renderRow("Joining Date", String(staff.joiningDate||"").split("T")[0])}
          {renderRow("Assigned To", staff.assignedTo||"—")}
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-emerald-500" /> Contact</h3>
          {renderRow("Phone", staff.phone)}
          {renderRow("Email", staff.email||"—")}
          {renderRow("Address", staff.address)}
        </div>
        {isSuperAdmin && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <h3 className="font-black text-gray-700 mb-3 text-xs uppercase tracking-wide flex items-center gap-2"><IndianRupee className="w-3.5 h-3.5 text-rose-500" /> Salary</h3>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <p className="text-xs text-gray-400">Monthly</p>
              <p className="text-2xl font-black text-emerald-700">₹{staff.salary.toLocaleString("en-IN")}</p>
              <p className="text-xs text-gray-400 mt-0.5">Annual: ₹{(staff.salary*12).toLocaleString("en-IN")}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function StaffManagement() {
  const { staffs, addStaff, updateStaff, deleteStaff, generateStaffPassword, staffRoles, schools, currentUser } = useSchoolData();
  const isSuperAdmin = currentUser.role === "super_admin";
  const isAccountant = currentUser.role === "accountant";
  const confirm = useConfirm();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("All");
  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Staff|null>(null);
  const [viewingStaff, setViewingStaff] = useState<Staff|null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [revealedCreds, setRevealedCreds] = useState<{ username: string; password: string }|null>(null);

  const now = schoolDate();
  const [formData, setFormData] = useState({ staffId:"", name:"", role:staffRoles[0]||"Driver", phone:"", email:"", joiningDate:now, salary:0, address:"", assignedTo:"" });
  const [formSchool, setFormSchool] = useState(schools[0]||"");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const markTouched = (f: string) => setTouched(t => (t[f] ? t : { ...t, [f]: true }));
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const fieldErrors: Record<string, string> = {
    name: !formData.name.trim() ? "Required" : "",
    phone: !/^\d{10}$/.test(formData.phone) ? "Enter a valid 10-digit phone number" : "",
    email: formData.email && !emailRe.test(formData.email) ? "Enter a valid email" : "",
    salary: isSuperAdmin && !(formData.salary > 0) ? "Required" : "",
    address: !formData.address.trim() ? "Required" : "",
  };
  const fieldCls = (f: string) => `w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 ${touched[f] && fieldErrors[f] ? "border-red-400 focus:ring-red-400" : "border-gray-200 focus:ring-blue-400"}`;

  // For a new staff member, predict the next ID from the current max DB id (mirrors Student ID)
  const previewStaffId = `STF-${String(staffs.reduce((m, s) => Math.max(m, s.id), 0) + 1).padStart(5, "0")}`;

  // Photo is optional — can be attached now or added/replaced later from the staff member's profile.
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoFile, setPhotoFile] = useState<File|null>(null);
  const [photoPreview, setPhotoPreview] = useState<string|null>(null);
  const [photoError, setPhotoError] = useState<string|null>(null);
  const handlePhotoPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const resetForm = () => { setFormData({staffId:previewStaffId,name:"",role:staffRoles[0]||"Driver",phone:"",email:"",joiningDate:now,salary:0,address:"",assignedTo:""}); setFormSchool(schools[0]||""); setEditingStaff(null); setTouched({}); setPhotoFile(null); setPhotoPreview(null); setPhotoError(null); };

  const openEdit = (s: Staff) => {
    setEditingStaff(s);
    setFormData({staffId:s.staffId,name:s.name,role:s.role,phone:s.phone,email:s.email||"",joiningDate:s.joiningDate,salary:s.salary,address:s.address,assignedTo:s.assignedTo||""});
    setFormSchool(s.school||schools[0]||"");
    setTouched({});
    setPhotoFile(null); setPhotoPreview(null); setPhotoError(null);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (Object.values(fieldErrors).some(Boolean)) {
      setTouched(t => ({ ...t, name:true, phone:true, email:true, salary:true, address:true }));
      return;
    }
    let targetStaffId: string|undefined;
    if (editingStaff) {
      if (!(await confirm(`Save changes to ${editingStaff.name}?`))) return;
      const ch: string[] = [];
      if (formData.name!==editingStaff.name) ch.push(`Name: "${editingStaff.name}" → "${formData.name}"`);
      if (formData.role!==editingStaff.role) ch.push(`Role: ${editingStaff.role} → ${formData.role}`);
      if (formData.salary!==editingStaff.salary) ch.push(`Salary: ₹${editingStaff.salary} → ₹${formData.salary}`);
      await updateStaff(editingStaff.id, {...formData,school:formSchool}, ch.join("; ")||"Updated");
      targetStaffId = editingStaff.staffId;
    } else {
      if (!(await confirm(`Add new staff member "${formData.name}"?`))) return;
      const result = await addStaff({...formData,school:formSchool} as any);
      targetStaffId = result?.staffId;
    }
    if (photoFile && targetStaffId) {
      const photoForm = new FormData();
      photoForm.append("file", photoFile);
      const photoRes = await fetch(`/api/people/photo/${targetStaffId}`, { method: "POST", body: photoForm });
      if (!photoRes.ok) {
        setPhotoError("Staff member saved, but the photo upload failed. You can add it later from their profile.");
        return;
      }
      notifyPhotoUploaded(targetStaffId);
    }
    setShowModal(false); resetForm();
  };

  const handleDelete = async (id: number, name: string) => { if (await confirm(`Delete staff member "${name}"?`, { danger: true, confirmLabel: "Delete" })) deleteStaff(id); };

  const filtered = useMemo(() => staffs.filter(s => {
    if (selectedRole!=="All" && s.role!==selectedRole) return false;
    if (searchTerm.trim()) { const q=searchTerm.toLowerCase(); return s.name.toLowerCase().includes(q)||s.staffId.toLowerCase().includes(q)||s.role.toLowerCase().includes(q); }
    return true;
  }), [staffs, searchTerm, selectedRole]);

  const handleGeneratePassword = async (staff: Staff) => {
    const message = staff.hasLogin
      ? `Reset ${staff.name}'s password? Their current password will stop working immediately.`
      : `Generate a login password for ${staff.name}?`;
    if (!(await confirm(message, staff.hasLogin ? { danger: true, confirmLabel: "Reset" } : { confirmLabel: "Generate" }))) return;
    setPasswordBusy(true);
    try {
      const creds = await generateStaffPassword(staff.id);
      if (creds) setRevealedCreds(creds);
    } finally {
      setPasswordBusy(false);
    }
  };

  if (viewingStaff) {
    const latest = staffs.find(s=>s.id===viewingStaff.id) ?? viewingStaff;
    return (
      <>
        <StaffDetailView staff={latest} onBack={()=>setViewingStaff(null)} onEdit={s=>{setViewingStaff(null);openEdit(s);}} isSuperAdmin={isSuperAdmin} onGeneratePassword={handleGeneratePassword} passwordBusy={passwordBusy} />
        {revealedCreds && <PasswordRevealModal username={revealedCreds.username} password={revealedCreds.password} onClose={()=>setRevealedCreds(null)} />}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div>
            <h2 className="text-xl font-black text-gray-800">Staff Management</h2>
            <p className="text-sm text-gray-500 mt-0.5">{filtered.length} staff member(s)</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 min-w-[160px] md:flex-none">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="text" placeholder="Search name, ID, role…" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full md:w-56 pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
            </div>
            <select value={selectedRole} onChange={e=>setSelectedRole(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none flex-shrink-0">
              <option value="All">All Roles</option>
              {staffRoles.map(r=><option key={r}>{r}</option>)}
            </select>
            {isSuperAdmin && <button onClick={()=>{resetForm();setShowModal(true);}} className="flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-semibold flex-shrink-0 w-full sm:w-auto"><Plus className="w-4 h-4" /> Add Staff</button>}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map(s => {
          return (
            <div key={s.id} onClick={()=>setViewingStaff(s)} className="bg-white rounded-xl shadow-sm border border-gray-100 hover:shadow-md hover:border-blue-200 transition-all cursor-pointer group p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <PersonAvatar personId={s.staffId} name={s.name} size="sm" />
                  <div className="min-w-0">
                    <h3 className="font-bold text-gray-800 truncate group-hover:text-blue-700">{s.name}</h3>
                    <p className="text-xs text-blue-600 font-semibold">{s.staffId}</p>
                  </div>
                </div>
                <div className="flex gap-1.5 ml-2" onClick={e=>e.stopPropagation()}>
                  <button onClick={()=>setViewingStaff(s)} aria-label={`View ${s.name}`} title="View" className="text-blue-500 hover:text-blue-700 p-1.5 rounded-lg hover:bg-blue-50"><Eye className="w-4 h-4" /></button>
                  <button onClick={()=>openEdit(s)} aria-label={`Edit ${s.name}`} title="Edit" className="text-emerald-500 hover:text-emerald-700 p-1.5 rounded-lg hover:bg-emerald-50"><Edit className="w-4 h-4" /></button>
                  {isSuperAdmin && <button onClick={()=>handleDelete(s.id,s.name)} aria-label={`Delete ${s.name}`} title="Delete" className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
                </div>
              </div>
              <div className="space-y-2 text-sm">
                <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${ROLE_COLOR[s.role]||"bg-gray-100 text-gray-700"}`}>{s.role}</span>
                <div className="grid grid-cols-2 gap-2">
                  <div><p className="text-xs text-gray-400">Phone</p><p className="font-semibold text-gray-700">{s.phone}</p></div>
                  <div><p className="text-xs text-gray-400">Joined</p><p className="font-semibold text-gray-700">{String(s.joiningDate||"").split("T")[0]}</p></div>
                </div>
                {s.assignedTo && <div><p className="text-xs text-gray-400">Assigned to</p><p className="font-semibold text-gray-700 text-xs">{s.assignedTo}</p></div>}
                {isSuperAdmin && <div className="bg-green-50 border border-green-200 rounded-xl p-3"><p className="text-xs text-gray-500">Monthly Salary</p><p className="font-black text-green-700">₹{s.salary.toLocaleString("en-IN")}</p></div>}
              </div>
            </div>
          );
        })}
      </div>
      {filtered.length===0 && <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-16 text-center"><p className="text-gray-400 text-sm">No staff found.</p></div>}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between rounded-t-2xl">
              <h2 className="text-lg font-black text-gray-800">{editingStaff?"Edit Staff":"Add New Staff"}</h2>
              <button onClick={()=>{setShowModal(false);resetForm();}} className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-500" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Staff ID *</label>
                  <input type="text" value={editingStaff ? editingStaff.staffId : (formData.staffId||previewStaffId)} readOnly className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-600 font-mono cursor-not-allowed" /></div>
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Photo</label>
                  <div className="flex items-center gap-3">
                    {photoPreview ? (
                      <img src={photoPreview} alt="Preview" className="w-12 h-12 rounded-full object-cover flex-shrink-0" />
                    ) : (
                      <PersonAvatar personId={editingStaff?.staffId} name={formData.name || "?"} size="sm" />
                    )}
                    <button type="button" onClick={()=>photoInputRef.current?.click()}
                      className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                      <Upload className="w-3.5 h-3.5" />{photoPreview || editingStaff?.staffId ? "Replace" : "Upload"}
                    </button>
                    <input ref={photoInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handlePhotoPicked} />
                  </div>
                </div>
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Full Name *</label>
                  <input type="text" maxLength={50} value={formData.name||""} onChange={e=>setFormData({...formData,name:e.target.value.replace(/[^\p{L}\p{M}0-9 ]/gu,"").slice(0,50)})} onBlur={()=>markTouched("name")} required className={fieldCls("name")} />
                  {touched.name && fieldErrors.name && <p className="text-xs text-red-600 mt-1">{fieldErrors.name}</p>}</div>
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Phone *</label>
                  <input type="tel" inputMode="numeric" maxLength={10} value={formData.phone||""} onChange={e=>setFormData({...formData,phone:e.target.value.replace(/\D/g,"").slice(0,10)})} onBlur={()=>markTouched("phone")} required className={fieldCls("phone")} />
                  {touched.phone && fieldErrors.phone && <p className="text-xs text-red-600 mt-1">{fieldErrors.phone}</p>}</div>
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Email</label>
                  <input type="email" maxLength={50} value={formData.email||""} onChange={e=>setFormData({...formData,email:e.target.value.slice(0,50)})} onBlur={()=>markTouched("email")} className={fieldCls("email")} />
                  {touched.email && fieldErrors.email && <p className="text-xs text-red-600 mt-1">{fieldErrors.email}</p>}</div>
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Role *</label>
                  <select value={formData.role} onChange={e=>{const role=e.target.value; setFormData({...formData,role,assignedTo:role==="Driver"?formData.assignedTo:""});}} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
                    {staffRoles.map(r=><option key={r}>{r}</option>)}
                  </select></div>
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Joining Date *</label>
                  <input type="date" value={formData.joiningDate} onChange={e=>setFormData({...formData,joiningDate:e.target.value})} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" required /></div>
                {isSuperAdmin && (
                  <div><label className="block text-xs font-semibold text-gray-600 mb-1">Monthly Salary (₹) *</label>
                    <input type="text" inputMode="numeric" value={formData.salary} onChange={e=>setFormData({...formData,salary:Number(e.target.value.replace(/[^0-9]/g,"").slice(0,12))})} onBlur={()=>markTouched("salary")} className={fieldCls("salary")} />
                    {touched.salary && fieldErrors.salary && <p className="text-xs text-red-600 mt-1">{fieldErrors.salary}</p>}</div>
                )}
                {formData.role==="Driver" && (
                  <div><label className="block text-xs font-semibold text-gray-600 mb-1">Assigned Route</label>
                    <div className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-600 cursor-not-allowed">{formData.assignedTo || "Not assigned"}</div>
                    <p className="text-xs text-gray-400 mt-0.5">Set from Transportation → Edit Route (Driver Name)</p></div>
                )}
              </div>
              <div><label className="block text-xs font-semibold text-gray-600 mb-1">Address *</label>
                <textarea value={formData.address} maxLength={250} onChange={e=>setFormData({...formData,address:e.target.value.slice(0,250)})} onBlur={()=>markTouched("address")} rows={2} className={`${fieldCls("address")} resize-none`} required />
                {touched.address && fieldErrors.address && <p className="text-xs text-red-600 mt-1">{fieldErrors.address}</p>}</div>
              {photoError && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 font-semibold">{photoError}</div>}
              <div className="flex gap-3 justify-end pt-4 border-t">
                <button type="button" onClick={()=>{setShowModal(false);resetForm();}} className="px-5 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                <button type="button" onClick={handleSave} className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700">{editingStaff?"Update":"Add Staff"}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
