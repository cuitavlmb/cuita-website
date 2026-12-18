"use client";
import { fmtLocalDateTime } from "@/lib/timestamps";
import { formatTime12 } from "@/lib/time12";
import { overallGradeOf, schoolDate } from "@/config/school.config";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  ArrowLeft, User, BookOpen, FileText, Wallet,
  Edit, Save, X, Plus, IndianRupee, Download, Upload, Check, Eye,
  AlertCircle, Clock, ShieldCheck, GraduationCap, MapPin, Phone, Hash, Star, Receipt,
  CalendarDays, CheckCircle, XCircle, TrendingUp, KeyRound, Copy,
} from "lucide-react";
import {
  useSchoolData, Student, FeeEdit, StudentDocuments, ClassFeeStructure, ClassItem,
  calcStudentTotalFee, calcFeePaymentBreakdown, AttendanceRecord,
} from "@/context/SuperAdminDataContext";
import DropPointPicker, { findVillage } from "@/components/shared/DropPointPicker";
import { useConfirm } from "@/context/ConfirmContext";
import { copyToClipboard } from "@/lib/utils";
import { generateFeeReceiptPDF, formatStudentAddress, nextReceiptNumber, FeeReceiptItem } from "@/lib/feeReceiptPdf";
import { generateDrudikaranaPDF, renderDrudikaranaCanvas } from "@/lib/drudikaranaPdf";
import { useReportCardBuilder, fetchReportExtras, CARD_KIND_LABEL } from "@/components/super-admin/ReportCardTab";
import type { CardKind } from "@/lib/reportCardData";
import { generateStudyCertificatePDF, renderStudyCertificateCanvas } from "@/lib/studyCertificatePdf";
import { CertificateDialog, type CertKind } from "@/components/super-admin/CertificateDialog";
import type { CertExtras } from "@/lib/certificateExtras";
import type { StudentKn } from "@/lib/kannadaTransliterate";
import PersonAvatar, { notifyPhotoUploaded } from "@/components/shared/PersonAvatar";
import { CurrencyInput, filterAmount } from "@/components/shared/CurrencyInput";

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (n: number) => `₹${(n ?? 0).toLocaleString("en-IN")}`;
const fmtDate = (d?: string) => {
  if (!d) return "—";
  const parts = d.split("T")[0].split("-");
  if (parts.length < 3) return d;
  const [y, m, day] = parts;
  const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${day} ${M[parseInt(m)-1]} ${y}`;
};
/** Text value of a field that may come back from the database as a number or null. */
const str = (v: unknown) => (v == null ? "" : String(v));
const classLabel = (c: string, classList: ClassItem[]) => classList.find(cl => cl.id === c)?.name ?? c;

// RTE students: these fee categories are forced to ₹0. Application, Van and Hostel fees stay editable.
const RTE_ZERO_FEE_KEYS = ["tuitionFee","developmentFee","previousYearPending"] as const;

const GRADE_COLOR: Record<string,string> = {
  A1:"bg-emerald-100 text-emerald-700 border-emerald-200", A2:"bg-green-100 text-green-700 border-green-200",
  B1:"bg-teal-100 text-teal-700 border-teal-200",          B2:"bg-blue-100 text-blue-700 border-blue-200",
  C1:"bg-indigo-100 text-indigo-700 border-indigo-200",    C2:"bg-purple-100 text-purple-700 border-purple-200",
  D:"bg-amber-100 text-amber-700 border-amber-200",        E:"bg-red-100 text-red-700 border-red-200",
  "A+":"bg-emerald-100 text-emerald-700 border-emerald-200",
  "A":"bg-green-100 text-green-700 border-green-200",
  "B+":"bg-teal-100 text-teal-700 border-teal-200",
  "B":"bg-blue-100 text-blue-700 border-blue-200",
  "C":"bg-indigo-100 text-indigo-700 border-indigo-200",
};

// ── Tab types ─────────────────────────────────────────────────────────────────
type Tab = "profile"|"fee-payment"|"receipts"|"marks"|"attendance"|"documents";
const TABS: {id:Tab;label:string;icon:React.ElementType}[] = [
  {id:"profile",     label:"Profile",       icon:User},
  {id:"fee-payment", label:"Fee & Payment", icon:Wallet},
  {id:"receipts",    label:"Receipts",      icon:Receipt},
  {id:"marks",       label:"Marks",         icon:BookOpen},
  {id:"attendance",  label:"Attendance",    icon:CalendarDays},
  {id:"documents",   label:"Documents",     icon:FileText},
];

// ── Editable Field ────────────────────────────────────────────────────────────
function EditableField({ label, value, onChange, editing, maxLength, filter, error, onBlur, required, multiline, inputMode }: {
  label:string; value:string; onChange:(v:string)=>void; editing:boolean;
  maxLength?:number; filter?:(v:string)=>string; error?:string; onBlur?:()=>void; required?:boolean; multiline?:boolean; inputMode?:"numeric"|"text";
}) {
  return (
    <div className="py-2.5 border-b border-gray-50 last:border-0">
      <p className="text-xs text-gray-400 mb-0.5">{label}{required && <span className="text-red-500"> *</span>}</p>
      {editing
        ? <>
            {multiline
              ? <textarea value={value} maxLength={maxLength} rows={3} aria-label={label}
                  onChange={e=>onChange(filter ? filter(e.target.value) : e.target.value)}
                  onBlur={onBlur}
                  className={`w-full px-2 py-1 text-sm font-semibold text-gray-800 border rounded focus:outline-none focus:ring-2 resize-none ${error ? "border-red-400 focus:ring-red-400" : "border-blue-300 focus:ring-blue-400"}`} />
              : <input type="text" value={value} maxLength={maxLength} inputMode={inputMode}
                  onChange={e=>onChange(filter ? filter(e.target.value) : e.target.value)}
                  onBlur={onBlur}
                  className={`w-full px-2 py-1 text-sm font-semibold text-gray-800 border rounded focus:outline-none focus:ring-2 ${error ? "border-red-400 focus:ring-red-400" : "border-blue-300 focus:ring-blue-400"}`} />}
            {error && <p data-field-error className="text-red-500 text-xs mt-1">{error}</p>}
          </>
        : <p className="text-sm font-semibold text-gray-800 break-words whitespace-pre-wrap">{value||"—"}</p>
      }
    </div>
  );
}

// ── Profile Tab ───────────────────────────────────────────────────────────────
function ProfileTab({ s, onUpdate, canEditFees=false }: { s:Student; onUpdate:(u:Partial<Student>,r?:string)=>void; canEditFees?:boolean }) {
  const { routes, villages, feeStructures, classList, currentUser, transportRatePerKm } = useSchoolData();
  // Aadhaar, father's Aadhaar, SATS, PEN and caste are office-only — hidden in the teacher's view
  const isTeacher = currentUser.role === "teacher";
  const confirm = useConfirm();
  const studentRoute = routes.find(r=>r.id===s.transportRouteId)??null;
  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState({
    name:str(s.name), dob:(s.dob??"").split("T")[0], gender:s.gender, aadhaar:str(s.aadhaar),
    caste:str(s.caste), pincode:str(s.pincode), village:str(s.village),
    taluk:str(s.taluk), city:str(s.city), school:s.school??"",
    fatherName:str(s.fatherName), motherName:str(s.motherName),
    fatherPhone:str(s.fatherPhone), motherPhone:str(s.motherPhone),
    transportRouteId:s.transportRouteId??0, dropPoint:s.dropPoint??"", dropVillageId:s.dropVillageId??null,
    admissionNumber:s.admissionNumber??"", regNo:s.regNo??"", rollNo:s.rollNo??"", satsNumber:s.satsNumber??"", penNumber:s.penNumber??"", fatherAadhaar:s.fatherAadhaar??"", otherDetails:s.otherDetails??"",
    dateOfAdmission:(s.dateOfAdmission??"").split("T")[0],
    class:s.class??"", section:s.section??"",
  });
  const [editReason, setEditReason] = useState("");
  const [reasonError, setReasonError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string,string>>({});
  // Save sits at the top of the page but the errors are further down: say why nothing saved, and scroll to it
  const [saveHint, setSaveHint] = useState<string|null>(null);
  const reasonRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const scrollToFirstError = () => requestAnimationFrame(() => {
    fieldsRef.current?.querySelector("[data-field-error]")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  // Transport / Travel Mode is derived from the Fee Structure tab (Hostel Fee / Van Fee), not editable here.
  const transportLabel = s.hasHostel && s.hasTransport ? "Both" : s.hasHostel ? "Hostel" : s.hasTransport ? "Van" : "Self";

  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [photoMsg, setPhotoMsg] = useState<string|null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const handlePhotoRemove = async () => {
    if (!s.studentId) return;
    if (!(await confirm("Remove this student's photo?"))) return;
    setPhotoUploading(true);
    try {
      const res = await fetch(`/api/people/photo/${s.studentId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Remove failed");
      setPhotoVersion(v => v + 1);
      notifyPhotoUploaded(s.studentId);
      setPhotoMsg("Photo removed.");
    } catch {
      setPhotoMsg("Could not remove the photo — please try again.");
    } finally {
      setPhotoUploading(false);
      setTimeout(() => setPhotoMsg(null), 3000);
    }
  };
  const handlePhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !s.studentId) return;
    setPhotoUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/people/photo/${s.studentId}`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setPhotoVersion(v => v + 1);
      notifyPhotoUploaded(s.studentId);
      setPhotoMsg("Photo updated successfully.");
    } catch {
      setPhotoMsg("Photo upload failed — please try again (JPEG/PNG, max 5MB).");
    } finally {
      setPhotoUploading(false);
      setTimeout(() => setPhotoMsg(null), 3000);
    }
  };

  const handleSave = async () => {
    // Validate: required / format fields (same rules as Add Student)
    const newFieldErrors: Record<string,string> = {};
    let hasFieldError = false;
    const setErr = (f:string,m:string) => { newFieldErrors[f]=m; hasFieldError=true; };
    if (str(editData.name).trim()==="") setErr("name","Student Name is required");
    const aadhaarDigits = str(editData.aadhaar).replace(/\D/g,"");
    if (aadhaarDigits.length>0 && aadhaarDigits.length!==12) setErr("aadhaar","Enter all 12 digits (XXXX-XXXX-XXXX)");
    const faDigits = str(editData.fatherAadhaar).replace(/\D/g,"");
    if (faDigits.length>0 && faDigits.length!==12) setErr("fatherAadhaar","Enter all 12 digits (XXXX-XXXX-XXXX)");
    const pin = str(editData.pincode), fPhone = str(editData.fatherPhone), mPhone = str(editData.motherPhone);
    if (pin.length>0 && pin.length!==6) setErr("pincode","Enter all 6 digits");
    if (str(editData.fatherName).trim()==="") setErr("fatherName","Father's Name is required");
    if (fPhone.trim()==="") setErr("fatherPhone","Father's Phone is required");
    else if (fPhone.length!==10) setErr("fatherPhone","Enter exactly 10 digits");
    if (mPhone.length>0 && mPhone.length!==10) setErr("motherPhone","Enter exactly 10 digits");
    if (hasFieldError) {
      setFieldErrors(newFieldErrors);
      setSaveHint("Please fix the highlighted fields below.");
      scrollToFirstError();
      return;
    }

    if (!editReason.trim()) {
      setReasonError(true);
      setSaveHint("Enter the reason for editing before saving.");
      reasonRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      reasonRef.current?.querySelector("input")?.focus();
      return;
    }
    setSaveHint(null);
    if (!(await confirm("Save changes to this student's details?"))) return;

    const classChanged = editData.class !== s.class || editData.school !== s.school || editData.section !== s.section;
    let updatedFees = { ...s.fees };

    // Van fee is purely distance-based (route stop km × the school-wide rate),
    // not class-dependent — recompute it from the (possibly just-changed) route/
    // drop point whenever this form is saved, not only when class also changed.
    let vanFee = s.fees.vanFee || 0;
    if (s.hasTransport) {
      const stop = findVillage(villages, editData.dropVillageId, editData.dropPoint);
      vanFee = stop ? Math.round(stop.distanceKm * transportRatePerKm) : 0;
    }
    updatedFees.vanFee = vanFee;

    if (classChanged && editData.school && editData.class) {
      const matchBase = (f: ClassFeeStructure) =>
        f.school === editData.school && f.class === editData.class && f.studentType === s.studentType;
      // Exact section match first, then any match for same school/class/type as fallback
      const fs = (feeStructures as ClassFeeStructure[]).find(f => {
        if (!matchBase(f)) return false;
        return !f.section || f.section === "";
      }) ?? (feeStructures as ClassFeeStructure[]).find(f => matchBase(f));

      if (fs) {
        const rte = s.isRTO || false;

        // Application, Admission, Sports, Examination, Uniform, Cultural Activities,
        // Annual Day, Books, Hostel and Other are never RTE-exempt — only Tuition/
        // Navodaya/Development are zeroed for RTE students. Hostel is a flat
        // per-class default (like every other category) — no rate × month-count math.
        // Overpayment is never parked in Other Fee here — calcStudentTotalFee +
        // the extraCollected banner (Fee & Payment tab) are the single place that
        // surfaces surplus, so Other Fee only ever reflects the real class amount.
        updatedFees = {
          ...s.fees,
          applicationFee:         fs.applicationFee,
          applicationFeeDiscount: Math.min(s.fees.applicationFeeDiscount||0, fs.applicationFee),
          admissionFee:           fs.admissionFee || 0,
          admissionFeeDiscount:   Math.min(s.fees.admissionFeeDiscount||0, fs.admissionFee || 0),
          tuitionFee:             rte ? 0 : fs.tuitionFee,
          tuitionFeeDiscount:     rte ? 0 : Math.min(s.fees.tuitionFeeDiscount||0, fs.tuitionFee),
          sportsFee:              fs.sportsFee || 0,
          sportsFeeDiscount:      Math.min(s.fees.sportsFeeDiscount||0, fs.sportsFee || 0),
          examinationFee:         fs.examinationFee || 0,
          examinationFeeDiscount: Math.min(s.fees.examinationFeeDiscount||0, fs.examinationFee || 0),
          uniformFee:             fs.uniformFee || 0,
          uniformFeeDiscount:     Math.min(s.fees.uniformFeeDiscount||0, fs.uniformFee || 0),
          culturalActivitiesFee:         fs.culturalActivitiesFee || 0,
          culturalActivitiesFeeDiscount: Math.min(s.fees.culturalActivitiesFeeDiscount||0, fs.culturalActivitiesFee || 0),
          annualDayFee:           fs.annualDayFee || 0,
          annualDayFeeDiscount:   Math.min(s.fees.annualDayFeeDiscount||0, fs.annualDayFee || 0),
          booksFee:               fs.booksFee || 0,
          booksFeeDiscount:       Math.min(s.fees.booksFeeDiscount||0, fs.booksFee || 0),
          developmentFee:         rte ? 0 : fs.developmentFee,
          developmentFeeDiscount: rte ? 0 : Math.min(s.fees.developmentFeeDiscount||0, fs.developmentFee),
          hostelFee:              fs.hostelFee || 0,
          hostelFeeDiscount:      Math.min(s.fees.hostelFeeDiscount||0, fs.hostelFee || 0),
          otherFee:               fs.otherFee || 0,
          otherFeeDiscount:       Math.min(s.fees.otherFeeDiscount||0, fs.otherFee || 0),
          vanFee,
        };
      }
    }

    onUpdate({
      name:editData.name, dob:editData.dob, gender:editData.gender,
      aadhaar:editData.aadhaar, caste:editData.caste, pincode:editData.pincode,
      village:editData.village, taluk:editData.taluk, city:editData.city,
      school:editData.school, fatherName:editData.fatherName, motherName:editData.motherName,
      fatherPhone:editData.fatherPhone, motherPhone:editData.motherPhone,
      transportRouteId:editData.transportRouteId, dropPoint:editData.dropPoint, dropVillageId:editData.dropVillageId,
      admissionNumber:editData.admissionNumber, regNo:editData.regNo, rollNo:editData.rollNo, satsNumber:editData.satsNumber, penNumber:editData.penNumber, fatherAadhaar:editData.fatherAadhaar, otherDetails:editData.otherDetails,
      dateOfAdmission:editData.dateOfAdmission,
      class:editData.class, section:editData.section,
      studentType:s.studentType, admissionYear:s.admissionYear, isRTO:s.isRTO,
      fees:updatedFees, customFees:s.customFees, feeEdits:s.feeEdits,
    } as any, `Updated student details: ${editReason}`);
    setEditing(false); setEditReason(""); setReasonError(false); setFieldErrors({}); setSaveHint(null);
  };
  const handleCancel = () => {
    setEditData({ name:str(s.name), dob:(s.dob??"").split("T")[0], gender:s.gender, aadhaar:str(s.aadhaar), caste:str(s.caste), pincode:str(s.pincode), village:str(s.village), taluk:str(s.taluk), city:str(s.city), school:s.school??"", fatherName:str(s.fatherName), motherName:str(s.motherName), fatherPhone:str(s.fatherPhone), motherPhone:str(s.motherPhone), transportRouteId:s.transportRouteId??0, dropPoint:s.dropPoint??"", dropVillageId:s.dropVillageId??null, admissionNumber:s.admissionNumber??"", regNo:s.regNo??"", rollNo:s.rollNo??"", satsNumber:s.satsNumber??"", penNumber:s.penNumber??"", fatherAadhaar:s.fatherAadhaar??"", otherDetails:s.otherDetails??"", dateOfAdmission:(s.dateOfAdmission??"").split("T")[0], class:s.class??"", section:s.section??"" });
    setEditing(false); setEditReason(""); setReasonError(false); setFieldErrors({}); setSaveHint(null);
  };

  return (
    <div className="space-y-5">
      {/* Student card */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] rounded-2xl p-5 text-white">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative flex-shrink-0">
            <PersonAvatar personId={s.studentId} name={s.name} gender={s.gender} size="md" refreshKey={photoVersion} />
            {canEditFees && (
              <button
                type="button"
                disabled={photoUploading || !s.studentId}
                onClick={() => photoInputRef.current?.click()}
                title={s.studentId ? "Change photo" : "Photo unavailable"}
                className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-white text-[#0f1e3d] flex items-center justify-center shadow disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
              </button>
            )}
            {canEditFees && (
              <button
                type="button"
                aria-label="Remove photo"
                title="Remove photo"
                disabled={photoUploading || !s.studentId}
                onClick={handlePhotoRemove}
                className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-white text-red-600 flex items-center justify-center shadow disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <input ref={photoInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handlePhotoPicked} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-lg leading-tight truncate">{s.name}</p>
            <p className="text-teal-300 text-sm truncate">{classLabel(s.class, classList)} · Section {s.section}</p>
          </div>
        </div>
        <div className="sm:text-right sm:ml-auto flex-shrink-0">
          {canEditFees && (!editing ? (
            <button onClick={()=>setEditing(true)} className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-sm font-medium transition-colors"><Edit className="w-4 h-4" /> Edit</button>
          ) : (
            <div className="flex items-center gap-2">
              <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 rounded-lg text-sm font-medium"><Save className="w-4 h-4" /> Save</button>
              <button onClick={handleCancel} className="flex items-center gap-2 px-4 py-2 bg-rose-500 hover:bg-rose-600 rounded-lg text-sm font-medium"><X className="w-4 h-4" /> Cancel</button>
            </div>
          ))}
          {editing && saveHint && <p role="alert" className="mt-2 text-xs font-semibold text-white bg-red-600 rounded-md px-2 py-1">⚠ {saveHint}</p>}
        </div>
      </div>

      {photoMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm px-4 py-3 rounded-xl flex items-center gap-2"><Check className="w-4 h-4" /> {photoMsg}</div>
      )}

      {/* Reason field */}
      {canEditFees && editing && (
        <div ref={reasonRef} className={`bg-amber-50 border ${reasonError?"border-red-400":"border-amber-200"} rounded-xl p-4`}>
          <label className="text-xs font-black text-amber-700 mb-2 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Reason for Editing <span className="text-red-500">*</span> (mandatory)</label>
          <input value={editReason} onChange={e=>{setEditReason(e.target.value);setReasonError(false);setSaveHint(null);}} placeholder="e.g. Name spelling correction, DOB update…"
            className={`w-full px-3 py-2 text-sm border ${reasonError?"border-red-400 bg-red-50":"border-amber-300"} rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400`} />
          {reasonError&&<p className="text-red-500 text-xs mt-1">⚠ Reason is required before saving.</p>}
          <p className="text-amber-600 text-xs mt-1.5">Edited by: <strong>{currentUser.name}</strong> · {new Date().toLocaleString("en-IN")}</p>
        </div>
      )}

      <div ref={fieldsRef} className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Personal Info */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 min-w-0">
          <h4 className="font-black text-gray-700 mb-3 text-sm flex items-center gap-2"><User className="w-4 h-4 text-blue-500" /> Personal Information</h4>
          <EditableField label="Student Name" required value={editData.name}
            onChange={v=>{ setEditData({...editData,name:v}); if (fieldErrors.name) setFieldErrors({...fieldErrors,name:""}); }}
            onBlur={()=>setFieldErrors({...fieldErrors,name: editData.name.trim()===""?"Student Name is required":""})}
            error={fieldErrors.name} maxLength={72}
            filter={v=>v.replace(/[^\p{L}\p{M}\s.'-]/gu,"").slice(0,72)}
            editing={editing} />
          <div className="py-2.5 border-b border-gray-50 last:border-0">
            <p className="text-xs text-gray-400 mb-0.5">Date of Birth</p>
            {editing
              ? <input type="date" value={editData.dob} onChange={e=>setEditData({...editData,dob:e.target.value})} className="w-full px-2 py-1 text-sm font-semibold text-gray-800 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400" />
              : <p className="text-sm font-semibold text-gray-800">{fmtDate(editData.dob)||"—"}</p>
            }
          </div>
          <div className="py-2.5 border-b border-gray-50 last:border-0">
            <p className="text-xs text-gray-400 mb-0.5">Gender</p>
            {editing
              ? <select value={editData.gender} onChange={e=>setEditData({...editData,gender:e.target.value})} className="w-full px-2 py-1 text-sm font-semibold text-gray-800 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400">
                  <option value="">Select Gender</option>
                  <option>Male</option><option>Female</option><option>Other</option>
                </select>
              : <p className="text-sm font-semibold text-gray-800">{editData.gender||"—"}</p>
            }
          </div>
          {!isTeacher && <>
          <EditableField label="Aadhaar Number" value={editData.aadhaar}
            onChange={v=>{
              const digits = v.replace(/\D/g,"").slice(0,12);
              const formatted = [digits.slice(0,4),digits.slice(4,8),digits.slice(8,12)].filter(Boolean).join("-");
              setEditData({...editData,aadhaar:formatted});
              if (fieldErrors.aadhaar) setFieldErrors({...fieldErrors,aadhaar:""});
            }}
            onBlur={()=>{
              const digits = editData.aadhaar.replace(/\D/g,"");
              setFieldErrors({...fieldErrors,aadhaar: digits.length>0 && digits.length!==12 ? "Enter all 12 digits (XXXX-XXXX-XXXX)" : ""});
            }}
            error={fieldErrors.aadhaar} maxLength={14}
            editing={editing} />
          <EditableField label="Caste Category" value={editData.caste}
            onChange={v=>setEditData({...editData,caste:v})}
            maxLength={50}
            filter={v=>v.replace(/[^A-Za-z0-9 ]/g,"").slice(0,50)}
            editing={editing} />
          </>}
          <div className="py-2.5 border-b border-gray-50">
            <p className="text-xs text-gray-400 mb-0.5">Student Type</p>
            <span className={`px-2 py-1 rounded text-xs font-bold ${s.studentType==="New Admission"?"bg-blue-100 text-blue-700":"bg-gray-100 text-gray-700"}`}>{s.studentType}</span>
          </div>
          <div className="py-2.5 border-b border-gray-50">
            <p className="text-xs text-gray-400 mb-0.5">Hostel Student</p>
            {s.hasHostel ? <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-bold">✓ Yes</span> : <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-bold">✗ No</span>}
          </div>
          {(s.class === "4" || s.class === "5" || s.hasNavodaya) && (
            <div className="py-2.5 border-b border-gray-50">
              <p className="text-xs text-gray-400 mb-0.5">Navodaya</p>
              {s.hasNavodaya ? <span className="px-2 py-1 bg-indigo-100 text-indigo-700 rounded text-xs font-bold">✓ Yes — follows Navodaya academics</span> : <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-bold">✗ No</span>}
            </div>
          )}
          <div className="py-2.5 border-b border-gray-50 last:border-0">
            <p className="text-xs text-gray-400 mb-0.5">Transport / Travel Mode</p>
            <p className="text-sm font-semibold text-gray-800">
              {transportLabel==="Both" ? "🏠🚌 Both (Hostel & Van)" : transportLabel==="Hostel" ? "🏠 Hostel" : transportLabel==="Van" ? "🚌 Van (School Van/Bus)" : "🚶 Self"}
            </p>
            <p className="text-[10px] text-gray-400 mt-0.5">Set from the Fee & Payment tab — add a Hostel Fee and/or Van Fee to change this.</p>
          </div>
          {/* Van Details */}
          {s.hasTransport && (
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 space-y-2 mt-2">
              <p className="text-xs font-black text-blue-700 flex items-center gap-1.5">🚌 Van & Route Details</p>
              {editing ? (
                <DropPointPicker compact dropVillageId={editData.dropVillageId} dropPoint={editData.dropPoint}
                  onChange={c=>setEditData({...editData,dropVillageId:c.dropVillageId,dropPoint:c.dropPoint,transportRouteId:c.transportRouteId??0})} />
              ) : studentRoute ? (
                <>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                    <div><span className="text-gray-500">Route Name</span><p className="font-semibold text-gray-800">{studentRoute.routeName}</p></div>
                    <div><span className="text-gray-500">Route No.</span><p className="font-semibold text-gray-800">{studentRoute.routeNo}</p></div>
                    <div><span className="text-gray-500">Bus / Van No.</span><p className="font-semibold text-blue-700">{studentRoute.busNumber}</p></div>
                    <div><span className="text-gray-500">Driver</span><p className="font-semibold text-gray-800">{studentRoute.driverName}</p></div>
                    <div><span className="text-gray-500">Driver Phone</span><p className="font-semibold text-gray-800">{studentRoute.driverPhone}</p></div>
                  </div>
                  {studentRoute.areas&&studentRoute.areas.length>0&&<div><span className="text-xs text-gray-500">Route Coverage</span><div className="flex flex-wrap gap-1 mt-1">{studentRoute.areas.map((area,i)=><span key={i} className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] rounded-full">{area.name} ({area.distanceKm} km)</span>)}</div></div>}
                  <div className="border-t border-blue-100 pt-2"><span className="text-xs text-gray-500">Drop Point</span><p className="font-semibold text-gray-800 text-sm mt-0.5">{s.dropPoint||<span className="text-gray-400 italic">Not set — click Edit to add</span>}</p></div>
                </>
              ) : <p className="text-xs text-gray-400 italic">No van/route assigned — click Edit to assign</p>}
            </div>
          )}
        </div>

        {/* Admission Info */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 min-w-0">
          <h4 className="font-black text-gray-700 mb-3 text-sm flex items-center gap-2"><GraduationCap className="w-4 h-4 text-emerald-500" /> Admission Details</h4>
          <EditableField label="Admission Number" value={editData.admissionNumber} onChange={v=>setEditData({...editData,admissionNumber:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\-/_.]/g,"").slice(0,50)} editing={editing} />
          <EditableField label="Registration Number" value={editData.regNo} onChange={v=>setEditData({...editData,regNo:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\-/_.]/g,"").slice(0,50)} editing={editing} />
          <EditableField label="Roll Number" value={editData.rollNo} onChange={v=>setEditData({...editData,rollNo:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\-/_.]/g,"").slice(0,50)} editing={editing} />
          {!isTeacher && <>
          <EditableField label="SATS Number" value={editData.satsNumber} onChange={v=>setEditData({...editData,satsNumber:v})} maxLength={20} filter={v=>v.replace(/\D/g,"").slice(0,20)} editing={editing} />
          <EditableField label="PEN Number" value={editData.penNumber} onChange={v=>setEditData({...editData,penNumber:v})} maxLength={11} filter={v=>v.replace(/\D/g,"").slice(0,11)} inputMode="numeric" editing={editing} />
          <EditableField label="Father's Aadhaar Number (optional)" value={editData.fatherAadhaar} onChange={v=>{const d=v.replace(/\D/g,"").slice(0,12);setEditData({...editData,fatherAadhaar:[d.slice(0,4),d.slice(4,8),d.slice(8,12)].filter(Boolean).join("-")});if (fieldErrors.fatherAadhaar) setFieldErrors({...fieldErrors,fatherAadhaar:""});}}
            onBlur={()=>{const d=str(editData.fatherAadhaar).replace(/\D/g,"");setFieldErrors({...fieldErrors,fatherAadhaar: d.length>0 && d.length!==12 ? "Enter all 12 digits (XXXX-XXXX-XXXX)" : ""});}}
            error={fieldErrors.fatherAadhaar} maxLength={14} inputMode="numeric" editing={editing} />
          </>}
          <EditableField label="Other Details" value={editData.otherDetails} onChange={v=>setEditData({...editData,otherDetails:v})} maxLength={500} filter={v=>v.slice(0,500)} multiline editing={editing} />
          <div className="py-2.5 border-b border-gray-50">
            <p className="text-xs text-gray-400 mb-0.5">Date of Admission</p>
            {editing
              ? <input type="date" value={editData.dateOfAdmission} onChange={e=>setEditData({...editData,dateOfAdmission:e.target.value})} className="w-full px-2 py-1 text-sm font-semibold text-gray-800 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400" />
              : <p className="text-sm font-semibold text-gray-800">{fmtDate(editData.dateOfAdmission)||"—"}</p>
            }
          </div>
          {/* Class → Section cascade */}
          <div className="py-2.5 border-b border-gray-50">
            <p className="text-xs text-gray-400 mb-0.5">Class</p>
            {editing
              ? <select value={editData.class} onChange={e=>setEditData({...editData,class:e.target.value,section:""})} className="w-full px-2 py-1 text-sm font-semibold text-gray-800 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400">
                  <option value="">Select Class</option>
                  {classList.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              : <p className="text-sm font-semibold text-gray-800">{classLabel(editData.class, classList)||"—"}</p>
            }
          </div>
          <div className="py-2.5 border-b border-gray-50 last:border-0">
            <p className="text-xs text-gray-400 mb-0.5">Section</p>
            {editing
              ? <select value={editData.section} onChange={e=>setEditData({...editData,section:e.target.value})} disabled={!editData.class} className="w-full px-2 py-1 text-sm font-semibold text-gray-800 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:bg-gray-50 disabled:text-gray-400">
                  <option value="">{editData.class ? "Select Section" : "Select Class first"}</option>
                  {(classList.find(c=>c.id===editData.class)?.sections??[]).map(sec=><option key={sec}>{sec}</option>)}
                </select>
              : <p className="text-sm font-semibold text-gray-800">{editData.section||"—"}</p>
            }
          </div>
        </div>

        {/* Address */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 min-w-0">
          <h4 className="font-black text-gray-700 mb-3 text-sm flex items-center gap-2"><MapPin className="w-4 h-4 text-rose-500" /> Address</h4>
          <EditableField label="Village" value={editData.village} onChange={v=>setEditData({...editData,village:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\s.,'-]/g,"").slice(0,50)} editing={editing} />
          <EditableField label="Taluk" value={editData.taluk} onChange={v=>setEditData({...editData,taluk:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\s.,'-]/g,"").slice(0,50)} editing={editing} />
          <EditableField label="City / District" value={editData.city} onChange={v=>setEditData({...editData,city:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\s.,'-]/g,"").slice(0,50)} editing={editing} />
          <EditableField label="Pincode" value={editData.pincode}
            onChange={v=>{ setEditData({...editData,pincode:v.replace(/[^0-9]/g,"").slice(0,6)}); if (fieldErrors.pincode) setFieldErrors({...fieldErrors,pincode:""}); }}
            onBlur={()=>setFieldErrors({...fieldErrors,pincode: editData.pincode.length>0 && editData.pincode.length!==6 ? "Enter all 6 digits" : ""})}
            error={fieldErrors.pincode} maxLength={6}
            editing={editing} />
        </div>

        {/* Parent Info */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 min-w-0">
          <h4 className="font-black text-gray-700 mb-3 text-sm flex items-center gap-2"><Phone className="w-4 h-4 text-purple-500" /> Parent / Guardian</h4>
          <EditableField label="Father's Name" required value={editData.fatherName}
            onChange={v=>{ setEditData({...editData,fatherName:v}); if (fieldErrors.fatherName) setFieldErrors({...fieldErrors,fatherName:""}); }}
            onBlur={()=>setFieldErrors({...fieldErrors,fatherName: editData.fatherName.trim()===""?"Father's Name is required":""})}
            error={fieldErrors.fatherName} maxLength={72}
            filter={v=>v.replace(/[^\p{L}\p{M}\s.'-]/gu,"").slice(0,72)}
            editing={editing} />
          <EditableField label="Father's Phone" required value={editData.fatherPhone}
            onChange={v=>{
              const digits = v.replace(/[^0-9]/g,"").slice(0,10);
              setEditData({...editData,fatherPhone:digits});
              if (fieldErrors.fatherPhone) setFieldErrors({...fieldErrors,fatherPhone:""});
            }}
            onBlur={()=>{
              const v = editData.fatherPhone;
              let msg = "";
              if (v.trim()==="") msg = "Father's Phone is required";
              else if (v.length!==10) msg = "Enter exactly 10 digits";
              setFieldErrors({...fieldErrors,fatherPhone:msg});
            }}
            error={fieldErrors.fatherPhone} maxLength={10}
            editing={editing} />
          <EditableField label="Mother's Name" value={editData.motherName}
            onChange={v=>setEditData({...editData,motherName:v})}
            maxLength={72}
            filter={v=>v.replace(/[^\p{L}\p{M}\s.'-]/gu,"").slice(0,72)}
            editing={editing} />
          <EditableField label="Mother's Phone" value={editData.motherPhone}
            onChange={v=>{
              const digits = v.replace(/[^0-9]/g,"").slice(0,10);
              setEditData({...editData,motherPhone:digits});
              if (fieldErrors.motherPhone) setFieldErrors({...fieldErrors,motherPhone:""});
            }}
            onBlur={()=>{
              const v = editData.motherPhone;
              setFieldErrors({...fieldErrors,motherPhone: v.length>0 && v.length!==10 ? "Enter exactly 10 digits" : ""});
            }}
            error={fieldErrors.motherPhone} maxLength={10}
            editing={editing} />
        </div>
      </div>
    </div>
  );
}

// ── Fee Payment Tab ───────────────────────────────────────────────────────────
function FeePaymentTab({ s, onUpdate, fixedAccountant, canEditFees=false }: { s:Student; onUpdate:(u:Partial<Student>,r?:string)=>void; fixedAccountant?:string; canEditFees?:boolean }) {
  const { addFeeCollection, feeCollections, currentUser, academicYear, classList } = useSchoolData();
  const isSuperAdmin = currentUser.role === "super_admin";
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [feeData, setFeeData] = useState({...s.fees, otherFee:s.fees.otherFee??0, otherFeeDiscount:s.fees.otherFeeDiscount??0});
  const paymentFormRef = useRef<HTMLDivElement>(null);

  const feesKey = JSON.stringify(s.fees);
  useEffect(() => {
    if (!editing) {
      setFeeData({...s.fees, otherFee:s.fees.otherFee??0, otherFeeDiscount:s.fees.otherFeeDiscount??0});
    }
  // feesKey is a stable string derived from s.fees — intentionally used instead of the object reference
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feesKey, editing]);
  const [discountReasons, setDiscountReasons] = useState<Record<string,string>>({});
  const [discountReasonErrors, setDiscountReasonErrors] = useState<Record<string,boolean>>({});

  const paymentBreakdown = calcFeePaymentBreakdown(s.id, feeCollections);
  const getPaidForFee = (label: string): number => {
    if(label==="Application Fee") return paymentBreakdown.applicationFeePaid;
    if(label==="Admission Fee") return paymentBreakdown.admissionFeePaid;
    if(label==="Tuition Fee") return paymentBreakdown.tuitionFeePaid;
    if(label==="Sports Fee") return paymentBreakdown.sportsFeePaid;
    if(label==="Examination Fee") return paymentBreakdown.examinationFeePaid;
    if(label==="Uniform Fee") return paymentBreakdown.uniformFeePaid;
    if(label==="Cultural Activities") return paymentBreakdown.culturalActivitiesFeePaid;
    if(label==="Annual Day") return paymentBreakdown.annualDayFeePaid;
    if(label==="Books Fee") return paymentBreakdown.booksFeePaid;
    if(label==="Development Fee") return paymentBreakdown.developmentFeePaid;
    if(label==="Van Fee") return paymentBreakdown.vanFeePaid;
    if(label.startsWith("Hostel Fee")) return paymentBreakdown.hostelFeePaid;
    if(label==="Prev Year Pending") return paymentBreakdown.previousYearPendingPaid;
    if(label==="Other Fee")         return paymentBreakdown.otherFeePaid;
    return 0;
  };

  const calcTotal = () => Math.max(0,
    (feeData.applicationFee-feeData.applicationFeeDiscount)+
    (feeData.admissionFee-feeData.admissionFeeDiscount)+
    (feeData.tuitionFee-feeData.tuitionFeeDiscount)+
    (feeData.developmentFee-feeData.developmentFeeDiscount)+
    (feeData.vanFee-feeData.vanFeeDiscount)+
    (s.hasHostel?(feeData.hostelFee-feeData.hostelFeeDiscount):0)+
    (feeData.sportsFee-feeData.sportsFeeDiscount)+
    (feeData.examinationFee-feeData.examinationFeeDiscount)+
    (feeData.uniformFee-feeData.uniformFeeDiscount)+
    (feeData.culturalActivitiesFee-feeData.culturalActivitiesFeeDiscount)+
    (feeData.annualDayFee-feeData.annualDayFeeDiscount)+
    (feeData.booksFee-feeData.booksFeeDiscount)+
    (feeData.previousYearPending-feeData.previousYearPendingDiscount)+
    ((feeData.otherFee??0)-(feeData.otherFeeDiscount??0))
  );
  const totalFee = editing ? calcTotal() : calcStudentTotalFee(s);
  const totalPaid = s.feesPaid;
  const balanceDue = Math.max(0, totalFee - totalPaid);
  const extraCollected = Math.max(0, totalPaid - totalFee);

  const feeFields = [
    { label:"Application Fee",   feeKey:"applicationFee"   as const, discountKey:"applicationFeeDiscount"   as const, fbKey:"fbApplicationFee" as const },
    { label:"Admission Fee",     feeKey:"admissionFee"     as const, discountKey:"admissionFeeDiscount"     as const, fbKey:"fbAdmissionFee" as const },
    { label:"Tuition Fee",       feeKey:"tuitionFee"       as const, discountKey:"tuitionFeeDiscount"       as const, fbKey:"fbTuitionFee" as const },
    { label:"Sports Fee",        feeKey:"sportsFee"        as const, discountKey:"sportsFeeDiscount"        as const, fbKey:"fbSportsFee" as const },
    { label:"Examination Fee",   feeKey:"examinationFee"   as const, discountKey:"examinationFeeDiscount"   as const, fbKey:"fbExaminationFee" as const },
    { label:"Uniform Fee",       feeKey:"uniformFee"       as const, discountKey:"uniformFeeDiscount"       as const, fbKey:"fbUniformFee" as const },
    { label:"Cultural Activities",feeKey:"culturalActivitiesFee" as const, discountKey:"culturalActivitiesFeeDiscount" as const, fbKey:"fbCulturalActivitiesFee" as const },
    { label:"Annual Day",        feeKey:"annualDayFee"     as const, discountKey:"annualDayFeeDiscount"     as const, fbKey:"fbAnnualDayFee" as const },
    { label:"Books Fee",         feeKey:"booksFee"         as const, discountKey:"booksFeeDiscount"         as const, fbKey:"fbBooksFee" as const },
    { label:"Development Fee",   feeKey:"developmentFee"   as const, discountKey:"developmentFeeDiscount"   as const, fbKey:"fbDevelopmentFee" as const },
    { label:"Van Fee",           feeKey:"vanFee"           as const, discountKey:"vanFeeDiscount"           as const, fbKey:"fbVanFee" as const },
    { label:"Hostel Fee",        feeKey:"hostelFee"        as const, discountKey:"hostelFeeDiscount"        as const, fbKey:"fbHostelFee" as const },
    { label:"Prev Year Pending", feeKey:"previousYearPending" as const, discountKey:"previousYearPendingDiscount" as const, fbKey:"fbPreviousYearPending" as const },
    { label:"Other Fee",         feeKey:"otherFee"            as const, discountKey:"otherFeeDiscount"            as const, fbKey:"fbOther" as const },
  ];
  // Hostel Fee only applies to boarders — hide the row entirely for non-boarders so
  // the breakdown, reallocation and Make Payment never show a phantom hostel amount
  // that calcStudentTotalFee (the Total) already excludes for them.
  const visibleFeeFields = s.hasHostel ? feeFields : feeFields.filter(f => f.feeKey !== "hostelFee");

  const getExistingReason = (label: string) => {
    const lastEdit = s.feeEdits?.filter(e=>e.field.includes(label)).sort((a,b)=>b.timestamp.localeCompare(a.timestamp))[0];
    return lastEdit?.reason || "";
  };

  // A category can end up over-collected (e.g. it was fully paid, then its fee amount
  // was lowered — by a direct edit, or by a class-level Fee Structure change cascading
  // down). Rather than let that surplus vanish into "✓" on its own row while other
  // categories still show real Pending (and still look collectible in Make Payment),
  // credit it top-down (same order as allocatePayment below) against whatever's still
  // owed elsewhere — adjusting BOTH the displayed Paid (capped at net + absorbed pool)
  // and Pending so the two stay mutually consistent. Whatever's left after every
  // category is covered is genuinely extra — that's what the extraCollected banner
  // reports. Doesn't touch feeData, payments, receipts, or the "fully paid" lock;
  // this is a display/derivation layer over the real fee_collections log.
  const reallocatedFees = useMemo(()=>{
    const raw = visibleFeeFields.map(f=>{
      const rteLocked=s.isRTO&&(RTE_ZERO_FEE_KEYS as readonly string[]).includes(f.feeKey);
      const net=rteLocked?0:((feeData[f.feeKey] as number)-(feeData[f.discountKey] as number));
      const rawPaid=getPaidForFee(f.label);
      const cappedPaid=Math.min(rawPaid,net);
      return { label:f.label, fbKey:f.fbKey, net, cappedPaid, surplus:Math.max(0,rawPaid-net) };
    });
    let pool = raw.reduce((sum,f)=>sum+f.surplus,0);
    const result: Record<string, { paid: number; pending: number }> = {};
    for (const f of raw) {
      const room = Math.max(0, f.net - f.cappedPaid);
      const absorbed = Math.min(pool, room);
      pool -= absorbed;
      result[f.label] = { paid: f.cappedPaid + absorbed, pending: room - absorbed };
    }
    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feeData, paymentBreakdown, s.isRTO, s.hasHostel]);

  const feesWithPending = useMemo(()=>
    visibleFeeFields
      .map(f=>({ label:f.label, fbKey:f.fbKey, pending:reallocatedFees[f.label]?.pending ?? 0 }))
      .filter(f=>f.pending>0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  , [reallocatedFees, s.hasHostel]);

  const [payAmount, setPayAmount] = useState("");
  const [selectedFeeTypes, setSelectedFeeTypes] = useState<string[]>(()=>feesWithPending[0]?[feesWithPending[0].label]:[]);
  const [payMode, setPayMode] = useState<"Cash"|"Online"|"DD"|"Cheque"|"UPI">("Cash");
  // Received By is locked to the logged-in user (accountant context passes fixedAccountant) — not editable.
  const receivedBy = fixedAccountant || currentUser.name;
  const [payNotes, setPayNotes] = useState("");
  const [payError, setPayError] = useState("");
  const [lastReceipt, setLastReceipt] = useState<null|{no:string;amount:number;mode:string;date:string;receivedBy:string;items:FeeReceiptItem[]}>(null);
  const [showPayConfirm, setShowPayConfirm] = useState(false);

  // Keep the selection in sync — drop heads that are no longer pending; if nothing
  // remains selected, fall back to the first available head.
  useEffect(() => {
    setSelectedFeeTypes(prev => {
      if (feesWithPending.length === 0) return prev.length === 0 ? prev : [];
      const still = prev.filter(t => feesWithPending.some(f => f.label === t));
      if (still.length === 0) return [feesWithPending[0].label];
      return still.length === prev.length ? prev : still;
    });
  }, [feesWithPending]);

  // Max receivable = sum of the selected heads' pendings.
  const selectedPendingTotal = feesWithPending.filter(f=>selectedFeeTypes.includes(f.label)).reduce((sum,f)=>sum+f.pending,0);

  // Allocates top-down in feesWithPending display order: fully clear the first
  // selected head, then the next — never split proportionally. Returns every
  // selected head (alloc may be 0) so the confirm popup can show skipped ones.
  const allocatePayment = (amount: number) => {
    let remaining = amount;
    return feesWithPending
      .filter(f => selectedFeeTypes.includes(f.label))
      .map(f => {
        const alloc = Math.min(remaining, f.pending); remaining -= alloc;
        return { label: f.label, fbKey: f.fbKey, alloc, cleared: alloc >= f.pending, stillPending: f.pending - alloc };
      });
  };
  const studentCols = feeCollections.filter(fc=>fc.studentId===s.id).sort((a,b)=>b.date.localeCompare(a.date));

  const handleSaveFeeStructure = async () => {
    let hasError = false; const errors: Record<string,boolean> = {};
    feeFields.forEach(f=>{
      const discChanged=feeData[f.discountKey]!==s.fees[f.discountKey];
      const feeChanged=feeData[f.feeKey]!==s.fees[f.feeKey];
      if((discChanged||feeChanged)&&!discountReasons[f.discountKey]?.trim()){errors[f.discountKey]=true;hasError=true;}
    });
    if(hasError){setDiscountReasonErrors(errors);return;}
    if(!(await confirm("Save changes to this student's fee structure?"))) return;
    const now=new Date().toISOString();
    const newFeeEdits: FeeEdit[] = [...(s.feeEdits??[])];
    const reasonParts: string[] = [];
    const editedBy = fixedAccountant || currentUser.name;
    feeFields.forEach(f=>{
      const discOld=s.fees[f.discountKey] as number; const discNew=feeData[f.discountKey] as number;
      const feeOld=s.fees[f.feeKey] as number; const feeNew=feeData[f.feeKey] as number;
      if(discNew!==discOld){const reason=discountReasons[f.discountKey]||"Updated";newFeeEdits.push({timestamp:now,editedBy,field:`${f.label} Discount`,oldValue:discOld,newValue:discNew,reason});reasonParts.push(`${f.label} discount: ${fmt(discOld)}→${fmt(discNew)} (${reason})`);}
      if(feeNew!==feeOld){const reason=discountReasons[f.discountKey]||"Fee amount updated";newFeeEdits.push({timestamp:now,editedBy,field:`${f.label} Amount`,oldValue:feeOld,newValue:feeNew,reason});reasonParts.push(`${f.label}: ${fmt(feeOld)}→${fmt(feeNew)} (${reason})`);}
    });
    // Transport / Travel Mode (Personal Info tab) is derived from these two fees.
    // Hostel Fee's row is hidden for non-boarders (visibleFeeFields), so feeData.hostelFee
    // can't actually be edited here for them — only recompute hasHostel from the amount
    // when the student was ALREADY a boarder (lets clearing the fee turn hostel off);
    // never let a leftover/default stored amount silently turn a non-boarder into one.
    onUpdate({
      fees:feeData, feeEdits:newFeeEdits,
      hasHostel: s.hasHostel ? feeData.hostelFee>0 : false,
      hasTransport: feeData.vanFee>0,
    },reasonParts.join("; ")||"Fee structure updated");
    setEditing(false); setDiscountReasons({}); setDiscountReasonErrors({});
  };


  const handlePay = async () => {
    // Validation already ran before the confirmation modal opened; these are a defensive guard.
    const amount=parseInt(payAmount);
    if(!amount||amount<=0){setPayError("Enter a valid amount.");return;}
    if(selectedFeeTypes.length===0){setPayError("Select at least one fee type.");return;}
    if(amount>selectedPendingTotal){setPayError(`Amount exceeds total pending for selected fees (${fmt(selectedPendingTotal)}).`);return;}
    setPayError("");
    const today=schoolDate();
    const time=new Date().toLocaleTimeString("en-IN",{hour12:false});
    const rcpNo=nextReceiptNumber(feeCollections, academicYear);
    const breakdown={fbTuitionFee:0,fbApplicationFee:0,fbVanFee:0,fbHostelFee:0,fbDevelopmentFee:0,fbPreviousYearPending:0,fbOther:0,fbAdmissionFee:0,fbSportsFee:0,fbExaminationFee:0,fbUniformFee:0,fbCulturalActivitiesFee:0,fbAnnualDayFee:0,fbBooksFee:0};
    allocatePayment(amount).forEach(a=>{ breakdown[a.fbKey]+=a.alloc; });
    addFeeCollection({studentId:s.id,studentName:s.name,admissionNumber:s.admissionNumber,class:s.class,section:s.section,school:s.school,rollNo:s.rollNo,amount,paymentMode:payMode,date:today,time,receiptNo:rcpNo,collectedBy:receivedBy,remarks:payNotes||undefined,...breakdown})
      .catch(err => setPayError(err?.message || "Failed to save payment"));
    // Receipt only lists the fee(s) actually paid in this transaction.
    const receiptItems: FeeReceiptItem[] = [
      { label:"Application Fee",  amount: breakdown.fbApplicationFee },
      { label:"Admission Fee",    amount: breakdown.fbAdmissionFee },
      { label:"Tuition Fee",      amount: breakdown.fbTuitionFee },
      { label:"Sports Fee",       amount: breakdown.fbSportsFee },
      { label:"Examination Fee",  amount: breakdown.fbExaminationFee },
      { label:"Uniform Fee",      amount: breakdown.fbUniformFee },
      { label:"Cultural Activities", amount: breakdown.fbCulturalActivitiesFee },
      { label:"Annual Day",       amount: breakdown.fbAnnualDayFee },
      { label:"Books Fee",        amount: breakdown.fbBooksFee },
      { label:"Development Fee",  amount: breakdown.fbDevelopmentFee },
      { label:"Van Fee",          amount: breakdown.fbVanFee },
      { label:"Hostel Fee",       amount: breakdown.fbHostelFee },
      { label:"Previous Yr Dues", amount: breakdown.fbPreviousYearPending },
      { label:"Other Fee",        amount: breakdown.fbOther },
    ].filter(i => i.amount > 0);
    setLastReceipt({no:rcpNo,amount,mode:payMode,date:today,receivedBy,items:receiptItems});
    setPayAmount(""); setPayNotes("");
  };

  const downloadReceipt = (r: typeof lastReceipt) => {
    if(!r) return;
    generateFeeReceiptPDF({
      school: s.school, receiptNo: r.no, date: r.date,
      studentName: s.name, class: classLabel(s.class, classList), section: s.section,
      fatherName: s.fatherName, mobile: s.fatherPhone, address: formatStudentAddress(s),
      items: r.items, total: r.amount, paymentMode: r.mode, receivedBy: r.receivedBy,
    });
  };

  if (!canEditFees) {
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
          <div className="min-w-0 bg-blue-50 rounded-xl p-3 sm:p-4"><p className="text-xs text-blue-500 font-semibold mb-1">Total Fee</p><p className="text-xl font-black text-blue-700 break-words">{fmt(totalFee)}</p></div>
          <div className="min-w-0 bg-emerald-50 rounded-xl p-3 sm:p-4"><p className="text-xs text-emerald-500 font-semibold mb-1">Total Paid</p><p className="text-xl font-black text-emerald-700 break-words">{fmt(totalPaid)}</p></div>
          <div className={`min-w-0 ${balanceDue>0?"bg-rose-50":"bg-emerald-50"} rounded-xl p-3 sm:p-4`}><p className={`text-xs font-semibold mb-1 ${balanceDue>0?"text-rose-500":"text-emerald-500"}`}>Pending</p><p className={`text-xl font-black break-words ${balanceDue>0?"text-rose-700":"text-emerald-700"}`}>{balanceDue>0?fmt(balanceDue):"Fully Paid ✓"}</p></div>
        </div>
        {extraCollected>0&&(
          <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">⚠ Extra amount collected from the student: {fmt(extraCollected)} — this exceeds the total fee currently due.</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Balance summary */}
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
          <div className="min-w-0 bg-blue-50 rounded-xl p-3 sm:p-4"><p className="text-xs text-blue-500 font-semibold mb-1">Total Fee</p><p className="text-xl font-black text-blue-700 break-words">{fmt(totalFee)}</p></div>
          <div className="min-w-0 bg-emerald-50 rounded-xl p-3 sm:p-4"><p className="text-xs text-emerald-500 font-semibold mb-1">Total Paid</p><p className="text-xl font-black text-emerald-700 break-words">{fmt(totalPaid)}</p></div>
          <div className={`min-w-0 ${balanceDue>0?"bg-rose-50":"bg-emerald-50"} rounded-xl p-3 sm:p-4`}><p className={`text-xs font-semibold mb-1 ${balanceDue>0?"text-rose-500":"text-emerald-500"}`}>Balance Due</p><p className={`text-xl font-black break-words ${balanceDue>0?"text-rose-700":"text-emerald-700"}`}>{balanceDue>0?fmt(balanceDue):"Fully Paid ✓"}</p></div>
        </div>
        {extraCollected>0&&(
          <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">⚠ Extra amount collected from the student: {fmt(extraCollected)} — this exceeds the total fee currently due.</p>
        )}
      </div>

      {/* Fee Structure */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
          <p className="text-sm font-black text-gray-700">Fee Structure Breakdown</p>
          <div className="flex gap-2">
            <button onClick={()=>paymentFormRef.current?.scrollIntoView({behavior:"smooth",block:"start"})} className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-medium"><IndianRupee className="w-3.5 h-3.5" /> Make Payment</button>
            {canEditFees&&(!editing?(
              <button onClick={()=>{
                if (s.isRTO) {
                  setFeeData(prev=>{
                    const next = {...prev};
                    RTE_ZERO_FEE_KEYS.forEach(k=>{ (next as any)[k]=0; (next as any)[`${k}Discount`]=0; });
                    return next;
                  });
                }
                setDiscountReasons(Object.fromEntries(feeFields.map(f=>[f.discountKey, getExistingReason(f.label)])));
                setEditing(true);
              }} className="flex items-center gap-2 px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-xs font-medium"><Edit className="w-3.5 h-3.5" /> Edit Structure</button>
            ):(
              <>
                <button onClick={handleSaveFeeStructure} className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-medium"><Save className="w-3.5 h-3.5" /> Save</button>
                <button onClick={()=>{setFeeData({...s.fees});setEditing(false);setDiscountReasons({});setDiscountReasonErrors({});}} className="flex items-center gap-2 px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-xs font-medium"><X className="w-3.5 h-3.5" /> Cancel</button>
              </>
            ))}
          </div>
        </div>
        {editing&&<div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-700 flex items-center gap-2"><ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" /><span>When changing a fee amount or discount, a <strong>mandatory reason</strong> must be provided.</span></div>}
        <div className="p-4 space-y-3">
          {visibleFeeFields.map(field=>{
            const rteLocked=s.isRTO&&(RTE_ZERO_FEE_KEYS as readonly string[]).includes(field.feeKey);
            const feeAmount=rteLocked?0:(feeData[field.feeKey] as number); const discountAmount=rteLocked?0:(feeData[field.discountKey] as number);
            const netAmount=feeAmount-discountAmount;
            const origFeeAmount=rteLocked?0:(s.fees[field.feeKey] as number); const origDiscountAmount=rteLocked?0:(s.fees[field.discountKey] as number);
            const discountChanged=editing&&!rteLocked&&discountAmount!==origDiscountAmount;
            const feeChanged=editing&&!rteLocked&&feeAmount!==origFeeAmount;
            const reasonRequired=discountChanged||feeChanged;
            const origNetAmount=origFeeAmount-origDiscountAmount;
            const fullyPaid=origNetAmount>0&&getPaidForFee(field.label)>=origNetAmount;
            const existingReason=getExistingReason(field.label);
            return (
              <div key={field.label} className="border border-gray-200 rounded-lg p-3">
                <p className="text-sm font-semibold text-gray-700 mb-3">{field.label} {rteLocked&&<span className="text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 align-middle">RTE — locked at ₹0</span>} {!rteLocked&&fullyPaid&&<span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 align-middle">✓ Fully Paid — locked</span>}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs">
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Fee Amount</label>
                    {editing&&!rteLocked&&!fullyPaid?<CurrencyInput value={feeAmount} onChange={n=>setFeeData({...feeData,[field.feeKey]:n})} className="w-full px-2 py-1.5 text-xs border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400" />:<p className="font-semibold text-gray-800 px-2 py-1.5 bg-gray-50 rounded break-words">{fmt(feeAmount)}</p>}</div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Discount</label>
                    {editing&&!rteLocked&&!fullyPaid?<CurrencyInput value={discountAmount} onChange={n=>{setFeeData({...feeData,[field.discountKey]:n});setDiscountReasonErrors({...discountReasonErrors,[field.discountKey]:false});}} className={`w-full px-2 py-1.5 text-xs border ${discountReasonErrors[field.discountKey]?"border-red-400":"border-emerald-300"} rounded focus:outline-none focus:ring-2 focus:ring-emerald-400`} />:<p className="font-semibold text-emerald-600 px-2 py-1.5 bg-emerald-50 rounded break-words">{discountAmount>0?`− ${fmt(discountAmount)}`:"—"}</p>}</div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Reason {editing&&reasonRequired&&<span className="text-red-500">*</span>}</label>
                    {editing&&!rteLocked&&!fullyPaid?<input value={discountReasons[field.discountKey]??existingReason} onChange={e=>{setDiscountReasons({...discountReasons,[field.discountKey]:e.target.value});setDiscountReasonErrors({...discountReasonErrors,[field.discountKey]:false});}} placeholder="e.g. Sibling discount, fee correction…" className={`w-full px-2 py-1.5 text-xs border ${discountReasonErrors[field.discountKey]?"border-red-400 bg-red-50":"border-amber-300 bg-amber-50"} rounded focus:outline-none focus:ring-2 focus:ring-amber-400`} />:<p className="text-gray-700 px-2 py-1.5 bg-amber-50 rounded border border-amber-200 truncate" title={existingReason}>{existingReason||"—"}</p>}</div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Net Amount</label><p className="font-bold text-blue-700 px-2 py-1.5 bg-blue-50 rounded break-words">{fmt(netAmount)}</p></div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Paid</label><p className="font-semibold text-emerald-700 px-2 py-1.5 bg-emerald-50 rounded border border-emerald-200 break-words">{fmt(reallocatedFees[field.label]?.paid ?? Math.min(getPaidForFee(field.label), netAmount))}</p></div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Pending</label>
                    {(()=>{const fp=reallocatedFees[field.label]?.pending ?? Math.max(0,netAmount-getPaidForFee(field.label));return<p className={`font-bold px-2 py-1.5 rounded border break-words ${fp>0?"text-rose-700 bg-rose-50 border-rose-200":"text-emerald-700 bg-emerald-50 border-emerald-200"}`}>{fp>0?fmt(fp):"✓"}</p>})()}
                  </div>
                </div>
                {editing&&discountReasonErrors[field.discountKey]&&<p className="text-red-500 text-xs mt-2">⚠ Reason required for fee amount or discount change</p>}
              </div>
            );
          })}
          {/* Custom Fees */}
          {(s.customFees||[]).map(customFee=>{
            const net=customFee.amount-customFee.discount;
            return(
              <div key={customFee.id} className="border border-purple-200 rounded-lg p-3 bg-purple-50/30">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold text-purple-700">{customFee.name} <span className="text-xs text-purple-500">(Custom)</span></p>
                  <button onClick={async ()=>{if(await confirm(`Delete custom fee "${customFee.name}"?`, { danger: true, confirmLabel: "Delete" })){onUpdate({customFees:s.customFees!.filter(f=>f.id!==customFee.id)},`Removed custom fee: ${customFee.name}`);}}} className="text-xs text-rose-600 hover:text-rose-800 flex items-center gap-1"><X className="w-3 h-3" /> Remove</button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 text-xs">
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Fee Amount</label><p className="font-semibold text-gray-800 px-2 py-1.5 bg-white rounded break-words">{fmt(customFee.amount)}</p></div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Discount</label><p className="font-semibold text-emerald-600 px-2 py-1.5 bg-emerald-50 rounded break-words">{customFee.discount>0?`− ${fmt(customFee.discount)}`:"—"}</p></div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Reason</label><p className="text-gray-700 px-2 py-1.5 bg-amber-50 rounded border border-amber-200">—</p></div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Net Amount</label><p className="font-bold text-blue-700 px-2 py-1.5 bg-blue-50 rounded break-words">{fmt(net)}</p></div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Paid</label><p className="font-semibold text-emerald-700 px-2 py-1.5 bg-emerald-50 rounded border border-emerald-200 break-words">{fmt(0)}</p></div>
                  <div className="min-w-0"><label className="text-gray-500 block mb-1">Pending</label><p className={`font-bold px-2 py-1.5 rounded border break-words ${net>0?"text-rose-700 bg-rose-50 border-rose-200":"text-emerald-700 bg-emerald-50 border-emerald-200"}`}>{net>0?fmt(net):"✓"}</p></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Payment form */}
      <div ref={paymentFormRef} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <h4 className="font-black text-gray-700 text-sm mb-4 flex items-center gap-2"><IndianRupee className="w-4 h-4 text-emerald-500" /> Record Fee Payment</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-gray-500 block">Fee Types <span className="text-red-500">*</span> <span className="text-gray-400 font-normal">(amount clears the first selected fee first, then the next)</span></label>
              {feesWithPending.length>1&&(
                <button type="button"
                  onClick={()=>{setSelectedFeeTypes(selectedFeeTypes.length===feesWithPending.length?[]:feesWithPending.map(f=>f.label));setPayError("");}}
                  className="text-xs font-semibold text-emerald-600 hover:text-emerald-800">
                  {selectedFeeTypes.length===feesWithPending.length?"Clear All":"Select All"}
                </button>
              )}
            </div>
            {feesWithPending.length===0
              ? <div className="px-3 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50 text-gray-400">No pending fees</div>
              : <div className="border border-gray-200 rounded-lg divide-y divide-gray-50 max-h-44 overflow-y-auto">
                  {feesWithPending.map(f=>(
                    <label key={f.label} className="flex items-center justify-between gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-emerald-50/40">
                      <span className="flex items-center gap-2">
                        <input type="checkbox" checked={selectedFeeTypes.includes(f.label)}
                          onChange={()=>{setSelectedFeeTypes(prev=>prev.includes(f.label)?prev.filter(t=>t!==f.label):[...prev,f.label]);setPayError("");}}
                          className="w-4 h-4 accent-emerald-600" />
                        <span className="text-gray-700 font-medium">{f.label}</span>
                      </span>
                      <span className="text-xs text-gray-500 whitespace-nowrap">Pending: {fmt(f.pending)}</span>
                    </label>
                  ))}
                </div>}
          </div>
          <div><label className="text-xs font-semibold text-gray-500 mb-1 block">Amount Paid (₹) <span className="text-red-500">*</span></label>
            <input type="text" inputMode="numeric" value={payAmount} onChange={e=>{setPayAmount(filterAmount(e.target.value));setPayError("");}} placeholder={`Max: ${fmt(selectedPendingTotal)}`} disabled={feesWithPending.length===0} className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:bg-gray-100 disabled:cursor-not-allowed" /></div>
          <div><label className="text-xs font-semibold text-gray-500 mb-1 block">Payment Mode <span className="text-red-500">*</span></label>
            <select value={payMode} onChange={e=>setPayMode(e.target.value as any)} className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400">
              <option>Cash</option><option>UPI</option><option>Online</option><option>Cheque</option><option>DD</option>
            </select></div>
          <div><label className="text-xs font-semibold text-gray-500 mb-1 block">Received By <span className="text-red-500">*</span></label>
            <div className="w-full px-3 py-2.5 text-sm border border-gray-100 rounded-lg bg-gray-50 text-gray-700 font-semibold">{receivedBy}</div></div>
          <div className="md:col-span-2"><label className="text-xs font-semibold text-gray-500 mb-1 block">Notes (optional)</label>
            <input value={payNotes} onChange={e=>setPayNotes(e.target.value)} placeholder="e.g. First installment, partial payment..." className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400" /></div>
        </div>
        {payError&&<p className="text-red-500 text-xs mt-2 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" />{payError}</p>}
        {feesWithPending.length===0&&<p className="text-emerald-600 text-xs mt-2 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> All fees fully paid!</p>}
        <button onClick={()=>{
          const amount=parseInt(payAmount);
          if(selectedFeeTypes.length===0){setPayError("Select at least one fee type.");return;}
          if(!amount||amount<=0){setPayError("Enter a valid amount.");return;}
          if(amount>selectedPendingTotal){setPayError(`Amount exceeds total pending for selected fees (${fmt(selectedPendingTotal)}).`);return;}
          setPayError(""); setShowPayConfirm(true);
        }} disabled={feesWithPending.length===0} className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed">
          <Check className="w-4 h-4" /> Generate Receipt
        </button>
      </div>

      {/* Payment confirmation popup */}
      {showPayConfirm&&(
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm w-full">
            <p className="font-black text-gray-800 text-base mb-1">Confirm Payment</p>
            <p className="text-gray-600 text-sm mb-3">Have you received the payment of <span className="font-bold text-emerald-600">{fmt(parseInt(payAmount)||0)}</span>?</p>
            {/* How the amount will be applied — first selected fee cleared first */}
            <div className="bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 mb-5 space-y-1">
              {allocatePayment(parseInt(payAmount)||0).map(a=>(
                <p key={a.fbKey} className="flex items-center justify-between gap-3 text-xs text-gray-600">
                  <span>{a.label}</span>
                  <span className="font-semibold text-gray-800 whitespace-nowrap">
                    {fmt(a.alloc)}{" "}
                    {a.cleared
                      ? <span className="text-emerald-600">· cleared ✓</span>
                      : a.alloc > 0
                        ? <span className="text-amber-600">· {fmt(a.stillPending)} still pending</span>
                        : <span className="text-gray-400">· not covered</span>}
                  </span>
                </p>
              ))}
            </div>
            <div className="flex gap-3">
              <button onClick={()=>{setShowPayConfirm(false);handlePay();}} className="flex-1 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-sm transition-colors">Yes, Generate Receipt</button>
              <button onClick={()=>setShowPayConfirm(false)} className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-semibold text-sm transition-colors">No</button>
            </div>
          </div>
        </div>
      )}

      {/* Last receipt */}
      {lastReceipt&&(
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div><p className="font-black text-emerald-700 text-sm flex items-center gap-1.5"><Check className="w-4 h-4" /> Payment Recorded!</p><p className="text-emerald-600 text-xs mt-0.5">Receipt No: {lastReceipt.no} · Amount: {fmt(lastReceipt.amount)} · Mode: {lastReceipt.mode}</p><p className="text-emerald-600 text-xs">Received by: {lastReceipt.receivedBy} · Balance Due: {fmt(Math.max(0,totalFee-s.feesPaid))}</p></div>
            <button onClick={()=>downloadReceipt(lastReceipt)} className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700"><Download className="w-3.5 h-3.5" /> Download Receipt</button>
          </div>
        </div>
      )}

      {/* Fee edit history — Super Admin only */}
      {isSuperAdmin && (s.feeEdits||[]).length>0&&(
        <div>
          <p className="text-sm font-black text-gray-700 mb-3 flex items-center gap-2"><Edit className="w-4 h-4 text-amber-500" /> Fee Structure Changes ({s.feeEdits!.length} edit{s.feeEdits!.length!==1?"s":""})</p>
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]"><thead className="bg-amber-50 border-b"><tr>{["Date","Field","Previous","New","Reason","Edited By"].map(h=><th key={h} className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-left whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-50">
                {[...s.feeEdits!].reverse().map((edit,idx)=>(
                  <tr key={idx} className="hover:bg-amber-50/30">
                    <td className="px-4 py-2.5 text-xs text-gray-500 whitespace-nowrap">{fmtLocalDateTime(edit.timestamp)}</td>
                    <td className="px-4 py-2.5 text-xs font-medium text-gray-700">{edit.field}</td>
                    <td className="px-4 py-2.5 text-xs text-gray-600">{edit.oldValue!==undefined?fmt(edit.oldValue):"—"}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold text-gray-800">{edit.newValue!==undefined?fmt(edit.newValue):"—"}</td>
                    <td className="px-4 py-2.5 text-xs text-amber-700 max-w-xs truncate" title={edit.reason}>{edit.reason||"—"}</td>
                    <td className="px-4 py-2.5 text-xs text-gray-600">{edit.editedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payment history */}
      <div>
        <p className="text-sm font-black text-gray-700 mb-3 flex items-center gap-2"><Clock className="w-4 h-4 text-gray-400" /> Payment History ({studentCols.length} transactions)</p>
        {studentCols.length===0?(
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm flex flex-col items-center justify-center py-12"><AlertCircle className="w-8 h-8 text-gray-200 mb-2" /><p className="text-gray-400 text-sm">No payments recorded yet</p></div>
        ):(
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]"><thead className="bg-gray-50 border-b"><tr>{["Date","Receipt No","Mode","Received By","Amount"].map(h=><th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-500 uppercase whitespace-nowrap ${h==="Amount"?"text-right":"text-left"}`}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-50">
                {studentCols.map(fc=>(
                  <tr key={fc.id} className="hover:bg-emerald-50/30">
                    <td className="px-4 py-2.5 text-xs text-gray-500 whitespace-nowrap">{fmtDate(fc.date)}<br/>{formatTime12(fc.time)}</td>
                    <td className="px-4 py-2.5 text-xs font-mono text-gray-600">{fc.receiptNo}</td>
                    <td className="px-4 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${fc.paymentMode==="Cash"?"bg-green-100 text-green-700":fc.paymentMode==="UPI"||fc.paymentMode==="Online"?"bg-blue-100 text-blue-700":"bg-purple-100 text-purple-700"}`}>{fc.paymentMode}</span></td>
                    <td className="px-4 py-2.5 text-xs text-gray-600">{fc.collectedBy}</td>
                    <td className="px-4 py-2.5 text-right font-black text-emerald-700">{fmt(fc.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-gray-200 bg-gray-50">
                <tr><td colSpan={4} className="px-4 py-3 font-black text-gray-700 text-sm">Total Paid</td><td className="px-4 py-3 text-right font-black text-emerald-700">{fmt(studentCols.reduce((s,fc)=>s+fc.amount,0))}</td></tr>
                <tr className={balanceDue>0?"bg-rose-50":"bg-emerald-50"}><td colSpan={4} className={`px-4 py-2.5 font-black text-sm ${balanceDue>0?"text-rose-700":"text-emerald-700"}`}>Balance Due</td><td className={`px-4 py-2.5 text-right font-black ${balanceDue>0?"text-rose-700":"text-emerald-700"}`}>{balanceDue>0?fmt(balanceDue):"Fully Paid ✓"}</td></tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Receipts Tab ──────────────────────────────────────────────────────────────
function ReceiptsTab({ s, fixedAccountant }: { s:Student; fixedAccountant?:string }) {
  const { feeCollections, classList } = useSchoolData();
  const studentCols = feeCollections.filter(fc=>fc.studentId===s.id).sort((a,b)=>b.date.localeCompare(a.date));
  const totalPaid = studentCols.reduce((sum,fc)=>sum+fc.amount,0);
  const paymentBreakdown = calcFeePaymentBreakdown(s.id, feeCollections);

  const ALL_FEE_KEYS = {
    applicationFee:true,admissionFee:true,tuitionFee:true,
    sportsFee:true,examinationFee:true,uniformFee:true,culturalActivitiesFee:true,annualDayFee:true,booksFee:true,
    developmentFee:true,vanFee:true,hostelFee:true,previousYearPending:true,otherFee:true,
  };
  const [selectedFees, setSelectedFees] = useState({...ALL_FEE_KEYS});
  const [selectedPendingFees, setSelectedPendingFees] = useState({...ALL_FEE_KEYS});

  const toggleAll = () => { const nv=!Object.values(selectedFees).every(v=>v); setSelectedFees(Object.fromEntries(Object.keys(ALL_FEE_KEYS).map(k=>[k,nv])) as typeof ALL_FEE_KEYS); };
  const toggleAllPending = () => { const nv=!Object.values(selectedPendingFees).every(v=>v); setSelectedPendingFees(Object.fromEntries(Object.keys(ALL_FEE_KEYS).map(k=>[k,nv])) as typeof ALL_FEE_KEYS); };

  // Hostel Fee only applies to boarders — omit it for non-boarders so receipts/pending
  // lists match the breakdown table and the Total (see visibleFeeFields above).
  const feeList = [
    {key:"applicationFee"as const,label:"Application Fee",amount:s.fees.applicationFee,discount:s.fees.applicationFeeDiscount,paid:paymentBreakdown.applicationFeePaid},
    {key:"admissionFee"as const,label:"Admission Fee",amount:s.fees.admissionFee,discount:s.fees.admissionFeeDiscount,paid:paymentBreakdown.admissionFeePaid},
    {key:"tuitionFee"as const,label:"Tuition Fee",amount:s.fees.tuitionFee,discount:s.fees.tuitionFeeDiscount,paid:paymentBreakdown.tuitionFeePaid},
    {key:"sportsFee"as const,label:"Sports Fee",amount:s.fees.sportsFee,discount:s.fees.sportsFeeDiscount,paid:paymentBreakdown.sportsFeePaid},
    {key:"examinationFee"as const,label:"Examination Fee",amount:s.fees.examinationFee,discount:s.fees.examinationFeeDiscount,paid:paymentBreakdown.examinationFeePaid},
    {key:"uniformFee"as const,label:"Uniform Fee",amount:s.fees.uniformFee,discount:s.fees.uniformFeeDiscount,paid:paymentBreakdown.uniformFeePaid},
    {key:"culturalActivitiesFee"as const,label:"Cultural Activities",amount:s.fees.culturalActivitiesFee,discount:s.fees.culturalActivitiesFeeDiscount,paid:paymentBreakdown.culturalActivitiesFeePaid},
    {key:"annualDayFee"as const,label:"Annual Day",amount:s.fees.annualDayFee,discount:s.fees.annualDayFeeDiscount,paid:paymentBreakdown.annualDayFeePaid},
    {key:"booksFee"as const,label:"Books Fee",amount:s.fees.booksFee,discount:s.fees.booksFeeDiscount,paid:paymentBreakdown.booksFeePaid},
    {key:"developmentFee"as const,label:"Development Fee",amount:s.fees.developmentFee,discount:s.fees.developmentFeeDiscount,paid:paymentBreakdown.developmentFeePaid},
    {key:"vanFee"as const,label:"Van Fee",amount:s.fees.vanFee,discount:s.fees.vanFeeDiscount,paid:paymentBreakdown.vanFeePaid},
    ...(s.hasHostel ? [{key:"hostelFee"as const,label:"Hostel Fee",amount:s.fees.hostelFee,discount:s.fees.hostelFeeDiscount,paid:paymentBreakdown.hostelFeePaid}] : []),
    {key:"previousYearPending"as const,label:"Prev Year Pending",amount:s.fees.previousYearPending,discount:s.fees.previousYearPendingDiscount,paid:paymentBreakdown.previousYearPendingPaid},
    {key:"otherFee"as const,label:"Other Fee",amount:s.fees.otherFee,discount:s.fees.otherFeeDiscount,paid:paymentBreakdown.otherFeePaid},
  ];

  const downloadSelectedFeesReceipt = () => {
    const items: FeeReceiptItem[] = []; let selectedTotal = 0;
    feeList.forEach(fee=>{if(selectedFees[fee.key]&&fee.paid>0){items.push({label:fee.label,amount:fee.paid});selectedTotal+=fee.paid;}});
    if(items.length===0){alert(Object.values(selectedFees).some(v=>v)?"No paid fees found for selected items!":"Please select at least one fee!");return;}
    generateFeeReceiptPDF({
      school: s.school, date: schoolDate(),
      studentName: s.name, class: classLabel(s.class, classList), section: s.section,
      fatherName: s.fatherName, mobile: s.fatherPhone, address: formatStudentAddress(s),
      items, total: selectedTotal, heading: "PAID FEE DETAILS",
    });
  };

  const downloadPendingFeesDetails = () => {
    const items: FeeReceiptItem[] = []; let totalPending = 0;
    feeList.forEach(fee=>{if(selectedPendingFees[fee.key]){const netDue=fee.amount-fee.discount;const pending=Math.max(0,netDue-fee.paid);if(pending>0){items.push({label:fee.label,amount:netDue,paid:fee.paid,pending});totalPending+=pending;}}});
    if(items.length===0){alert("No pending fees found for selected items!");return;}
    generateFeeReceiptPDF({
      school: s.school, date: schoolDate(),
      studentName: s.name, class: classLabel(s.class, classList), section: s.section,
      fatherName: s.fatherName, mobile: s.fatherPhone, address: formatStudentAddress(s),
      items, total: totalPending, heading: "PENDING FEE DETAILS", tableColumns: 3,
    });
  };

  return (
    <div className="space-y-4">
      {/* Select fees for receipt */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <div className="flex items-center justify-between mb-3"><p className="text-sm font-black text-gray-700">Select Fees for Receipt</p><button onClick={toggleAll} className="text-xs font-medium text-blue-600 hover:text-blue-700">{Object.values(selectedFees).every(v=>v)?"Deselect All":"Select All"}</button></div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
          {feeList.map(fee=>(
            <label key={fee.key} className="flex items-center gap-2 p-2 border border-gray-200 rounded-lg cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-colors">
              <input type="checkbox" checked={selectedFees[fee.key]} onChange={e=>setSelectedFees({...selectedFees,[fee.key]:e.target.checked})} className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-2 focus:ring-blue-500 cursor-pointer" />
              <span className="text-xs font-medium text-gray-700 select-none">{fee.label}</span>
            </label>
          ))}
        </div>
        <button onClick={downloadSelectedFeesReceipt} disabled={Object.values(selectedFees).every(v=>!v)} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"><Download className="w-4 h-4 flex-shrink-0" /> Download Selected Fees Receipt</button>
      </div>

      {/* Select pending fees */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <div className="flex items-center justify-between mb-3"><p className="text-sm font-black text-gray-700">Select Fees for Pending Fee Details</p><button onClick={toggleAllPending} className="text-xs font-medium text-rose-600 hover:text-rose-700">{Object.values(selectedPendingFees).every(v=>v)?"Deselect All":"Select All"}</button></div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
          {feeList.map(fee=>{
            const netDue=fee.amount-fee.discount; const pending=Math.max(0,netDue-fee.paid);
            return(
              <label key={fee.key} className="flex items-center gap-2 p-2 border border-gray-200 rounded-lg cursor-pointer hover:bg-rose-50 hover:border-rose-300 transition-colors">
                <input type="checkbox" checked={selectedPendingFees[fee.key]} onChange={e=>setSelectedPendingFees({...selectedPendingFees,[fee.key]:e.target.checked})} className="w-4 h-4 text-rose-600 rounded border-gray-300 focus:ring-2 focus:ring-rose-500 cursor-pointer" />
                <div className="flex-1 select-none"><span className="text-xs font-medium text-gray-700 block">{fee.label}</span>{pending>0&&<span className="text-xs font-bold text-rose-600">₹{pending.toLocaleString("en-IN")} pending</span>}{pending===0&&netDue>0&&<span className="text-xs font-semibold text-green-600">✓ Paid</span>}{netDue===0&&<span className="text-xs text-gray-400">N/A</span>}</div>
              </label>
            );
          })}
        </div>
        <button onClick={downloadPendingFeesDetails} disabled={Object.values(selectedPendingFees).every(v=>!v)} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"><Download className="w-4 h-4 flex-shrink-0" /> Download Pending Fee Details</button>
      </div>

      {/* Payment history */}
      <div className="flex items-center justify-between"><p className="text-sm font-black text-gray-700">Payment History</p><p className="text-sm font-semibold text-emerald-600">Total Paid: {fmt(totalPaid)}</p></div>
      {studentCols.length===0?(
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm flex flex-col items-center justify-center py-16"><AlertCircle className="w-10 h-10 text-gray-200 mb-3" /><p className="text-gray-400 text-sm font-medium">No payments recorded yet</p></div>
      ):(
        <div className="space-y-3">
          {studentCols.map(fc=>(
            <div key={fc.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center"><Check className="w-5 h-5 text-emerald-600" /></div>
                  <div><p className="font-black text-gray-800 text-sm">Fee Payment</p><p className="text-xs text-gray-400 mt-0.5">{fc.receiptNo} · {fmtDate(fc.date)}</p><span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full mt-1 inline-block">{fc.paymentMode}</span></div>
                </div>
                <div className="text-right"><p className="text-lg font-black text-emerald-600">{fmt(fc.amount)}</p></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Marks Tab ─────────────────────────────────────────────────────────────────
function computeExamSummary(examRecord: any) {
  const subs = examRecord.subjects || examRecord.subjectMarks || [];
  const displayMarks = subs.map((sm: any) => {
    const isGradeSubj = sm.isGradeSubject || sm.grade != null;
    if (isGradeSubj) return { subject: sm.subject, maxMarks: 0, obtained: 0, grade: sm.grade ?? "—", isGradeSubject: true };
    const obtained = sm.obtainedMarks || 0; const max = sm.maxMarks || 0;
    const pct = max > 0 ? (obtained / max) * 100 : 0;
    if (sm.absent) return { subject: sm.subject, maxMarks: max, obtained: 0, grade: "Ab", isGradeSubject: false, absent: true };   // absent: counted as 0
    const grade = overallGradeOf(pct);
    return { subject: sm.subject, maxMarks: max, obtained, grade, isGradeSubject: false };
  });
  const marksOnly = displayMarks.filter((m: any) => !m.isGradeSubject);
  const totalObtained = marksOnly.reduce((s: number, m: any) => s + m.obtained, 0);
  const totalMax = marksOnly.reduce((s: number, m: any) => s + m.maxMarks, 0);
  const percentage = totalMax > 0 ? (totalObtained / totalMax) * 100 : 0;
  const overallGrade = totalMax === 0 ? "—" : overallGradeOf(percentage);
  return { displayMarks, totalObtained, totalMax, percentage, overallGrade };
}

function MarksTab({ s }: { s:Student }) {
  const { examMarks } = useSchoolData();
  const [selectedId, setSelectedId] = useState<number|null>(null);
  const contextMarks = examMarks.filter(em=>em.studentId===s.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));

  if (contextMarks.length === 0) return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm flex flex-col items-center justify-center py-16">
      <BookOpen className="w-10 h-10 text-gray-200 mb-3" />
      <p className="text-gray-400 text-sm font-medium">No marks recorded</p>
      <p className="text-gray-300 text-xs mt-1">Marks will appear once entered via Exam Management</p>
    </div>
  );

  // ── Detail view ──────────────────────────────────────────────────────────────
  if (selectedId !== null) {
    const examRecord = contextMarks.find(m => m.id === selectedId);
    if (!examRecord) { setSelectedId(null); return null; }
    const { displayMarks, totalObtained, totalMax, percentage, overallGrade } = computeExamSummary(examRecord);
    return (
      <div className="space-y-4">
        <button onClick={() => setSelectedId(null)}
          className="flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-800 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to all exams
        </button>
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl px-4 py-3">
          <div className="flex items-center justify-between">
            <div><p className="font-black text-blue-800 text-base">{examRecord.examType}</p><p className="text-xs text-blue-600 mt-0.5">{examRecord.academicYear}</p></div>
            <div className="text-right"><p className="text-xs text-blue-500 font-semibold">Total</p><p className="text-lg font-black text-blue-700">{totalObtained} / {totalMax}</p></div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
          <div className="min-w-0 bg-blue-50 rounded-xl p-3 sm:p-4"><p className="text-xs text-blue-500 font-semibold mb-1">Total Marks</p><p className="text-xl font-black text-blue-700 break-words">{totalObtained} / {totalMax}</p></div>
          <div className="min-w-0 bg-indigo-50 rounded-xl p-3 sm:p-4"><p className="text-xs text-indigo-500 font-semibold mb-1">Percentage</p><p className="text-xl font-black text-indigo-700 break-words">{percentage.toFixed(2)}%</p></div>
          <div className={`min-w-0 ${GRADE_COLOR[overallGrade]??"bg-gray-50"} rounded-xl p-3 sm:p-4 border`}><p className="text-xs font-semibold mb-1 opacity-70">Grade</p><p className="text-xl font-black break-words">{overallGrade}</p></div>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 bg-gray-50"><p className="text-sm font-black text-gray-700">Subject-wise Marks</p></div>
          <table className="w-full text-sm">
            <thead><tr className="border-b border-gray-50">{["Subject","Max","Obtained","%","Grade"].map(h=><th key={h} className={`${h==="Subject"?"text-left":"text-center"} px-4 py-2 text-xs font-semibold text-gray-400`}>{h}</th>)}</tr></thead>
            <tbody>
              {displayMarks.map((m: any, idx: number) => { const subPct=!m.isGradeSubject&&m.maxMarks>0?(m.obtained/m.maxMarks)*100:null; return (
                <tr key={idx} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-medium text-gray-700">{m.subject}{m.isGradeSubject&&<span className="ml-1.5 text-[10px] text-purple-500 font-semibold">(Grade)</span>}</td>
                  <td className="px-4 py-2.5 text-center text-gray-500">{m.isGradeSubject?"—":m.maxMarks}</td>
                  <td className="px-4 py-2.5 text-center font-semibold text-gray-800">{m.isGradeSubject?"—":m.absent?"Ab":m.obtained}</td>
                  <td className="px-4 py-2.5 text-center text-gray-600">{subPct!=null?`${subPct.toFixed(1)}%`:"—"}</td>
                  <td className="px-4 py-2.5 text-center"><span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${GRADE_COLOR[m.grade]??"bg-gray-100 text-gray-600 border-gray-200"}`}>{m.grade}</span></td>
                </tr>
              );})}
            </tbody>
            <tfoot><tr className="bg-gray-50 border-t-2 border-gray-200"><td className="px-4 py-3 font-black text-gray-800">Total</td><td className="px-4 py-3 text-center font-black text-gray-800">{totalMax}</td><td className="px-4 py-3 text-center font-black text-gray-800">{totalObtained}</td><td className="px-4 py-3 text-center font-black text-gray-800">{percentage.toFixed(2)}%</td><td className="px-4 py-3 text-center"><span className={`text-xs font-black px-2.5 py-1 rounded-full border ${GRADE_COLOR[overallGrade]??"bg-gray-100 text-gray-600 border-gray-200"}`}>{overallGrade}</span></td></tr></tfoot>
          </table>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4"><p className="text-xs font-semibold text-gray-500 mb-3">Grade Reference</p><div className="flex flex-wrap gap-2">{[{g:"A1",range:"91–100"},{g:"A2",range:"81–90"},{g:"B1",range:"71–80"},{g:"B2",range:"61–70"},{g:"C1",range:"51–60"},{g:"C2",range:"41–50"},{g:"D",range:"33–40"},{g:"E",range:"0–32"}].map(({g,range})=><span key={g} className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${GRADE_COLOR[g]??""}`}>{g}: {range}%</span>)}</div></div>
      </div>
    );
  }

  // ── Card list view ────────────────────────────────────────────────────────────
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-400 font-semibold px-0.5">{contextMarks.length} exam{contextMarks.length!==1?"s":""} with marks — click to view details</p>
      {contextMarks.map(examRecord => {
        const { totalObtained, totalMax, percentage, overallGrade } = computeExamSummary(examRecord);
        return (
          <button key={examRecord.id} onClick={() => setSelectedId(examRecord.id)}
            className="w-full text-left bg-white border border-gray-200 rounded-xl px-4 py-4 hover:border-blue-300 hover:shadow-md transition-all group">
            <div className="flex items-center justify-between">
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-800 text-sm group-hover:text-blue-700 transition-colors">{examRecord.examType}</p>
                <p className="text-xs text-gray-400 mt-0.5">{examRecord.academicYear}</p>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <div className="text-right">
                  <p className="text-sm font-black text-gray-700">{totalObtained} / {totalMax}</p>
                  <p className="text-xs text-gray-400">{percentage.toFixed(1)}%</p>
                </div>
                <span className={`text-xs font-black px-2.5 py-1 rounded-full border ${GRADE_COLOR[overallGrade]??"bg-gray-100 text-gray-600 border-gray-200"}`}>{overallGrade}</span>
                <ArrowLeft className="w-4 h-4 text-gray-300 group-hover:text-blue-400 rotate-180 transition-colors" />
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// Fields that actually appear on the Drudikarana Patra — editing these from the
// Documents tab updates the same student record the Profile tab edits.
type DrudikaranaFields = {
  name:string; fatherName:string; motherName:string; village:string; taluk:string;
  city:string; dob:string; caste:string; admissionNumber:string; satsNumber:string; gender:string;
};
const drudikaranaFieldsOf = (s: Student): DrudikaranaFields => ({
  name:s.name??"", fatherName:s.fatherName??"", motherName:s.motherName??"",
  village:s.village??"", taluk:s.taluk??"", city:s.city??"",
  dob:(s.dob??"").split("T")[0], caste:s.caste??"",
  admissionNumber:s.admissionNumber??"", satsNumber:s.satsNumber??"", gender:s.gender??"",
});

// ── Documents Tab ─────────────────────────────────────────────────────────────
function DocumentsTab({ s, canEditFees=false, onUpdate }: { s:Student; canEditFees?:boolean; onUpdate:(u:Partial<Student>)=>void }) {
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string|null>(null);

  const [previewUrl, setPreviewUrl] = useState<string|null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string|null>(null);
  // Which certificate the preview pop-up is showing, and the Study Certificate's own busy states.
  const [previewKind, setPreviewKind] = useState<"drudikarana"|"study"|"card"|CertKind>("drudikarana");
  // The two Kannada government certificates ask for their extra details first (CertificateDialog); the last answers are kept for the pop-up's Download.
  const [certDialog, setCertDialog] = useState<CertKind|null>(null);
  const [certExtras, setCertExtras] = useState<CertExtras|null>(null);
  // The student's Kannada name and address (saved, plus the automatic suggestion), printed on the two Kannada certificates.
  const [kn, setKn] = useState<{ saved: StudentKn; suggested: StudentKn }|null>(null);
  const [knEditOpen, setKnEditOpen] = useState(false);
  const [knEdit, setKnEdit] = useState<StudentKn>({ name:"", father:"", mother:"", village:"", taluk:"", district:"" });
  const [savingKn, setSavingKn] = useState(false);
  const [knError, setKnError] = useState("");
  useEffect(() => {
    let alive = true;
    fetch(`/api/super-admin/students/${s.id}/kannada`, { cache: "no-store" }).then(r => r.ok ? r.json() : null)
      .then(d => { if (alive && d?.saved) setKn(d); }).catch(() => { /* the certificates fall back to the automatic suggestion */ });
    return () => { alive = false; };
  }, [s.id]);
  // the student as the certificates see it: the saved Kannada text on top of the record
  const sKn: Student = useMemo(() => kn ? { ...s, nameKn: kn.saved.name, fatherNameKn: kn.saved.father, motherNameKn: kn.saved.mother, villageKn: kn.saved.village, talukKn: kn.saved.taluk, districtKn: kn.saved.district } : s, [s, kn]);
  const openKnEdit = () => {
    const sv = kn?.saved, sg = kn?.suggested;
    const f = (k: keyof StudentKn) => (sv?.[k] ?? "") || (sg?.[k] ?? "");
    setKnEdit({ name: f("name"), father: f("father"), mother: f("mother"), village: f("village"), taluk: f("taluk"), district: f("district") });
    setKnError(""); setKnEditOpen(true);
  };
  const saveKn = async () => {
    setSavingKn(true); setKnError("");
    try {
      const res = await fetch(`/api/super-admin/students/${s.id}/kannada`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(knEdit) });
      if (!res.ok) throw new Error();
      setKn({ saved: knEdit, suggested: kn?.suggested ?? knEdit });
      setKnEditOpen(false);
    } catch { setKnError("Could not save. Please try again."); }
    finally { setSavingKn(false); }
  };
  // Report cards: which semester the Semester row uses, which card the pop-up shows, and which action is running.
  const { buildFor: buildCard, academicYear } = useReportCardBuilder();
  const [cardSem, setCardSem] = useState<"sem1"|"sem2">("sem1");
  const [cardPreviewKind, setCardPreviewKind] = useState<CardKind>("annual");
  const [cardBusy, setCardBusy] = useState<string|null>(null);
  const [generatingStudy, setGeneratingStudy] = useState(false);
  const [previewingStudy, setPreviewingStudy] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editData, setEditData] = useState<DrudikaranaFields>(() => drudikaranaFieldsOf(s));
  const [savingEdit, setSavingEdit] = useState(false);

  const handleDownloadDrudikarana = async () => {
    setGenerating(true); setGenerateError(null);
    try { await generateDrudikaranaPDF(s); }
    catch { setGenerateError("Could not create the Drudikarana Patra. Please try again."); }
    finally { setGenerating(false); }
  };
  const handlePreviewDrudikarana = async () => {
    setPreviewing(true); setPreviewError(null);
    try {
      const canvas = await renderDrudikaranaCanvas(s);
      setPreviewKind("drudikarana");
      setPreviewUrl(canvas.toDataURL("image/png"));
    } catch { setPreviewError("Could not render the preview. Please try again."); }
    finally { setPreviewing(false); }
  };
  const handleDownloadStudy = async () => {
    setGeneratingStudy(true); setGenerateError(null);
    try { await generateStudyCertificatePDF(s); }
    catch { setGenerateError("Could not create the Study Certificate. Please try again."); }
    finally { setGeneratingStudy(false); }
  };
  const handlePreviewStudy = async () => {
    setPreviewingStudy(true); setPreviewError(null);
    try {
      const canvas = await renderStudyCertificateCanvas(s);
      setPreviewKind("study");
      setPreviewUrl(canvas.toDataURL("image/png"));
    } catch { setPreviewError("Could not render the preview. Please try again."); }
    finally { setPreviewingStudy(false); }
  };
  const previewCert = async (kind: CertKind, x: CertExtras) => {
    const canvas = kind==="rural"
      ? await (await import("@/lib/ruralStudyCertificatePdf")).renderRuralStudyCertificateCanvas(sKn, x)
      : await (await import("@/lib/study371CertificatePdf")).renderStudy371CertificateCanvas(sKn, x);
    setCertExtras(x); setPreviewKind(kind); setCertDialog(null);
    setPreviewUrl(canvas.toDataURL("image/png"));
  };
  const downloadCert = async (kind: CertKind, x: CertExtras) => {
    if (kind==="rural") await (await import("@/lib/ruralStudyCertificatePdf")).generateRuralStudyCertificatePDF(sKn, x);
    else await (await import("@/lib/study371CertificatePdf")).generateStudy371CertificatePDF(sKn, x);
    setCertExtras(x); setCertDialog(null);
  };
  const loadCard = async (kind: CardKind) => {
    const extras = (await fetchReportExtras(academicYear, { studentId: s.id }))[s.id];
    return buildCard(s, kind, extras);
  };
  const handlePreviewCard = async (kind: CardKind) => {
    setCardBusy(`preview-${kind}`); setPreviewError(null);
    try {
      const { renderReportCardCanvas } = await import("@/lib/reportCardPdf");
      const canvas = await renderReportCardCanvas(await loadCard(kind));
      setPreviewKind("card"); setCardPreviewKind(kind);
      setPreviewUrl(canvas.toDataURL("image/jpeg", 0.92));
    } catch { setPreviewError("Could not render the preview. Please try again."); }
    finally { setCardBusy(null); }
  };
  const handleDownloadCard = async (kind: CardKind) => {
    setCardBusy(`download-${kind}`); setGenerateError(null);
    try {
      const { generateReportCardPDF } = await import("@/lib/reportCardPdf");
      await generateReportCardPDF(await loadCard(kind));
    } catch { setGenerateError("Could not create the report card. Please try again."); }
    finally { setCardBusy(null); }
  };
  const openEditDrudikarana = () => { setEditData(drudikaranaFieldsOf(s)); setEditOpen(true); };
  const saveEditDrudikarana = async () => {
    setSavingEdit(true);
    try { await onUpdate(editData); setEditOpen(false); }
    finally { setSavingEdit(false); }
  };

  return (
    <div className="space-y-4">
      {generateError&&<div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3 rounded-xl flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {generateError}</div>}
      {previewError&&<div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3 rounded-xl flex items-center gap-2"><AlertCircle className="w-4 h-4" /> {previewError}</div>}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 flex items-center justify-center flex-shrink-0"><Star className="w-6 h-6 text-purple-600" /></div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-black text-gray-800 text-sm">Drudikarana Patra</p>
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1"><Check className="w-3 h-3" /> Auto-generated</span>
            </div>
            <p className="text-xs text-gray-500 mt-1.5">Filled from this student's details. Empty details print as blank lines to write by hand.</p>
          </div>
          <div className="flex flex-col gap-2 flex-shrink-0">
            <button onClick={handlePreviewDrudikarana} disabled={previewing} className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 px-3 py-1.5 rounded-lg transition-colors"><Eye className="w-3.5 h-3.5" /> {previewing?"Rendering...":"Preview"}</button>
            {canEditFees&&<button onClick={openEditDrudikarana} className="flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:text-violet-800 bg-violet-50 hover:bg-violet-100 px-3 py-1.5 rounded-lg transition-colors"><Edit className="w-3.5 h-3.5" /> Edit</button>}
            <button onClick={handleDownloadDrudikarana} disabled={generating} className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-3 py-1.5 rounded-lg transition-colors"><Download className="w-3.5 h-3.5" /> {generating?"Preparing...":"Download"}</button>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0"><GraduationCap className="w-6 h-6 text-blue-600" /></div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-black text-gray-800 text-sm">Study Certificate</p>
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1"><Check className="w-3 h-3" /> Auto-generated</span>
            </div>
            <p className="text-xs text-gray-500 mt-1.5">Filled from this student's details. Mother tongue, place of birth and the standards studied are not stored, so they print as blank lines to write by hand.</p>
          </div>
          <div className="flex flex-col gap-2 flex-shrink-0">
            <button onClick={handlePreviewStudy} disabled={previewingStudy} className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 px-3 py-1.5 rounded-lg transition-colors"><Eye className="w-3.5 h-3.5" /> {previewingStudy?"Rendering...":"Preview"}</button>
            {canEditFees&&<button onClick={openEditDrudikarana} className="flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:text-violet-800 bg-violet-50 hover:bg-violet-100 px-3 py-1.5 rounded-lg transition-colors"><Edit className="w-3.5 h-3.5" /> Edit</button>}
            <button onClick={handleDownloadStudy} disabled={generatingStudy} className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-3 py-1.5 rounded-lg transition-colors"><Download className="w-3.5 h-3.5" /> {generatingStudy?"Preparing...":"Download"}</button>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center flex-shrink-0"><GraduationCap className="w-6 h-6 text-amber-600" /></div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-black text-gray-800 text-sm">Rural Candidate Study Certificate (Namune-2)</p>
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1"><Check className="w-3 h-3" /> Auto-generated</span>
            </div>
            <p className="text-xs text-gray-500 mt-1.5">Kannada government form. Filled from this student's details; you confirm the classes studied, year passed and leaving date before it is made.</p>
          </div>
          <div className="flex flex-col gap-2 flex-shrink-0">
            <button onClick={()=>setCertDialog("rural")} className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors"><Eye className="w-3.5 h-3.5" /> Preview</button>
            {canEditFees&&<button onClick={openKnEdit} className="flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:text-violet-800 bg-violet-50 hover:bg-violet-100 px-3 py-1.5 rounded-lg transition-colors"><Edit className="w-3.5 h-3.5" /> Edit</button>}
            <button onClick={()=>setCertDialog("rural")} className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors"><Download className="w-3.5 h-3.5" /> Download</button>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 flex items-center justify-center flex-shrink-0"><FileText className="w-6 h-6 text-rose-600" /></div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-black text-gray-800 text-sm">Study Certificate — Article 371(J) (Annexure-C)</p>
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1"><Check className="w-3 h-3" /> Auto-generated</span>
            </div>
            <p className="text-xs text-gray-500 mt-1.5">Kannada government form for the Hyderabad-Karnataka region reservation. Filled from this student's details; you confirm the classes and exams passed before it is made.</p>
          </div>
          <div className="flex flex-col gap-2 flex-shrink-0">
            <button onClick={()=>setCertDialog("371j")} className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors"><Eye className="w-3.5 h-3.5" /> Preview</button>
            {canEditFees&&<button onClick={openKnEdit} className="flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:text-violet-800 bg-violet-50 hover:bg-violet-100 px-3 py-1.5 rounded-lg transition-colors"><Edit className="w-3.5 h-3.5" /> Edit</button>}
            <button onClick={()=>setCertDialog("371j")} className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg transition-colors"><Download className="w-3.5 h-3.5" /> Download</button>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center flex-shrink-0"><FileText className="w-6 h-6 text-indigo-600" /></div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-black text-gray-800 text-sm">Report Card — Semester</p>
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1"><Check className="w-3 h-3" /> Auto-generated</span>
              <select value={cardSem} onChange={e=>setCardSem(e.target.value as "sem1"|"sem2")} className="text-xs border border-gray-200 rounded-lg px-2 py-0.5 bg-white"><option value="sem1">Semester 1</option><option value="sem2">Semester 2</option></select>
            </div>
            <p className="text-xs text-gray-500 mt-1.5">Filled from this student's details, saved exam marks, attendance and class subjects. Anything not recorded is left blank. The five common grades are entered in Exams → Report Cards.</p>
          </div>
          <div className="flex flex-col gap-2 flex-shrink-0">
            <button onClick={()=>handlePreviewCard(cardSem)} disabled={cardBusy!==null} className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 px-3 py-1.5 rounded-lg transition-colors"><Eye className="w-3.5 h-3.5" /> {cardBusy===`preview-${cardSem}`?"Rendering...":"Preview"}</button>
            <button onClick={()=>handleDownloadCard(cardSem)} disabled={cardBusy!==null} className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-3 py-1.5 rounded-lg transition-colors"><Download className="w-3.5 h-3.5" /> {cardBusy===`download-${cardSem}`?"Preparing...":"Download"}</button>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-teal-50 flex items-center justify-center flex-shrink-0"><FileText className="w-6 h-6 text-teal-600" /></div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-black text-gray-800 text-sm">Report Card — Annual</p>
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1"><Check className="w-3 h-3" /> Auto-generated</span>
              
            </div>
            <p className="text-xs text-gray-500 mt-1.5">FA-3, FA-4 and SA-2 with the final result (SA-1 + SA-2 totals, percentage) and the class the student is promoted to.</p>
          </div>
          <div className="flex flex-col gap-2 flex-shrink-0">
            <button onClick={()=>handlePreviewCard("annual")} disabled={cardBusy!==null} className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 px-3 py-1.5 rounded-lg transition-colors"><Eye className="w-3.5 h-3.5" /> {cardBusy===`preview-${"annual"}`?"Rendering...":"Preview"}</button>
            <button onClick={()=>handleDownloadCard("annual")} disabled={cardBusy!==null} className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-3 py-1.5 rounded-lg transition-colors"><Download className="w-3.5 h-3.5" /> {cardBusy===`download-${"annual"}`?"Preparing...":"Download"}</button>
          </div>
        </div>
      </div>

      {previewUrl && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={()=>setPreviewUrl(null)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <p className="font-black text-gray-800 text-sm">{previewKind==="card"?`Report Card (${CARD_KIND_LABEL[cardPreviewKind]})`:previewKind==="study"?"Study Certificate":previewKind==="rural"?"Rural Candidate Study Certificate (Namune-2)":previewKind==="371j"?"Study Certificate — Article 371(J)":"Drudikarana Patra"} — Preview</p>
              <button onClick={()=>setPreviewUrl(null)} className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="overflow-auto p-4 bg-gray-50">
              <img src={previewUrl} alt={previewKind==="card"?"Report Card preview":previewKind==="study"?"Study Certificate preview":"Drudikarana Patra preview"} className="w-full rounded-lg border border-gray-200 shadow-sm" />
            </div>
            <div className="flex gap-3 justify-end px-5 py-3 border-t border-gray-100">
              <button onClick={()=>setPreviewUrl(null)} className="px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-50">Close</button>
              <button onClick={previewKind==="card"?()=>handleDownloadCard(cardPreviewKind):previewKind==="study"?handleDownloadStudy:(previewKind==="rural"||previewKind==="371j")?()=>{ if(certExtras) void downloadCert(previewKind, certExtras); }:handleDownloadDrudikarana} disabled={previewKind==="card"?cardBusy!==null:previewKind==="study"?generatingStudy:(previewKind==="rural"||previewKind==="371j")?!certExtras:generating} className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"><Download className="w-4 h-4" /> {(previewKind==="card"?cardBusy!==null:previewKind==="study"?generatingStudy:generating)?"Preparing...":"Download"}</button>
            </div>
          </div>
        </div>
      )}

      {certDialog && <CertificateDialog kind={certDialog} student={sKn} onClose={()=>setCertDialog(null)} onPreview={x=>previewCert(certDialog,x)} onDownload={x=>downloadCert(certDialog,x)} />}

      {knEditOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" role="dialog" aria-label="Edit Certificate Details (Kannada)">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between rounded-t-2xl">
              <p className="font-black text-gray-800 text-sm">Edit Certificate Details (Kannada)</p>
              <button onClick={()=>setKnEditOpen(false)} aria-label="Close" className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="p-5">
              <p className="text-xs text-gray-500 mb-3">The Rural Study Certificate (Namune-2) and the Study Certificate 371(J) (Annexure-C) are printed in Kannada. Each field starts with an automatic suggestion from the English record: please check the spelling. Saving keeps these on the student for next time.</p>
              <EditableField label="Student name (Kannada)" value={knEdit.name} onChange={v=>setKnEdit({...knEdit,name:v})} maxLength={80} filter={v=>v.slice(0,80)} editing />
              <EditableField label="Father's name (Kannada)" value={knEdit.father} onChange={v=>setKnEdit({...knEdit,father:v})} maxLength={80} filter={v=>v.slice(0,80)} editing />
              <EditableField label="Mother's name (Kannada)" value={knEdit.mother} onChange={v=>setKnEdit({...knEdit,mother:v})} maxLength={80} filter={v=>v.slice(0,80)} editing />
              <EditableField label="Village (Kannada)" value={knEdit.village} onChange={v=>setKnEdit({...knEdit,village:v})} maxLength={60} filter={v=>v.slice(0,60)} editing />
              <EditableField label="Taluk (Kannada)" value={knEdit.taluk} onChange={v=>setKnEdit({...knEdit,taluk:v})} maxLength={60} filter={v=>v.slice(0,60)} editing />
              <EditableField label="District (Kannada)" value={knEdit.district} onChange={v=>setKnEdit({...knEdit,district:v})} maxLength={60} filter={v=>v.slice(0,60)} editing />
              {knError && <p className="text-xs text-red-600 mt-2">{knError}</p>}
            </div>
            <div className="flex gap-3 justify-end px-5 py-4 border-t border-gray-100">
              <button onClick={()=>setKnEditOpen(false)} className="px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button onClick={saveKn} disabled={savingKn} className="flex items-center gap-1.5 px-4 py-2 bg-violet-600 text-white rounded-xl text-sm font-semibold hover:bg-violet-700 disabled:opacity-60"><Save className="w-4 h-4" /> {savingKn?"Saving...":"Save"}</button>
            </div>
          </div>
        </div>
      )}

      {editOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between rounded-t-2xl">
              <p className="font-black text-gray-800 text-sm">Edit Certificate Details</p>
              <button onClick={()=>setEditOpen(false)} className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
            </div>
            <div className="p-5">
              <p className="text-xs text-gray-500 mb-3">These are the student's actual details, used on the Drudikarana Patra and the Study Certificate. Saving here updates the student's record, the same as the Profile tab.</p>
              <EditableField label="Student Name" value={editData.name} onChange={v=>setEditData({...editData,name:v})} maxLength={72} filter={v=>v.replace(/[^\p{L}\p{M}\s.'-]/gu,"").slice(0,72)} editing />
              <div className="py-2.5 border-b border-gray-50">
                <p className="text-xs text-gray-400 mb-0.5">Gender</p>
                <select value={editData.gender} onChange={e=>setEditData({...editData,gender:e.target.value})} className="w-full px-2 py-1 text-sm font-semibold text-gray-800 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400">
                  <option value="">—</option><option>Male</option><option>Female</option><option>Other</option>
                </select>
              </div>
              <div className="py-2.5 border-b border-gray-50">
                <p className="text-xs text-gray-400 mb-0.5">Date of Birth</p>
                <input type="date" value={editData.dob} onChange={e=>setEditData({...editData,dob:e.target.value})} className="w-full px-2 py-1 text-sm font-semibold text-gray-800 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400" />
              </div>
              <EditableField label="Caste Category" value={editData.caste} onChange={v=>setEditData({...editData,caste:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9 ]/g,"").slice(0,50)} editing />
              <EditableField label="Father's Name" value={editData.fatherName} onChange={v=>setEditData({...editData,fatherName:v})} maxLength={72} filter={v=>v.replace(/[^\p{L}\p{M}\s.'-]/gu,"").slice(0,72)} editing />
              <EditableField label="Mother's Name" value={editData.motherName} onChange={v=>setEditData({...editData,motherName:v})} maxLength={72} filter={v=>v.replace(/[^\p{L}\p{M}\s.'-]/gu,"").slice(0,72)} editing />
              <EditableField label="Village" value={editData.village} onChange={v=>setEditData({...editData,village:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\s.,'-]/g,"").slice(0,50)} editing />
              <EditableField label="Taluk" value={editData.taluk} onChange={v=>setEditData({...editData,taluk:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\s.,'-]/g,"").slice(0,50)} editing />
              <EditableField label="City / District" value={editData.city} onChange={v=>setEditData({...editData,city:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\s.,'-]/g,"").slice(0,50)} editing />
              <EditableField label="Admission Number" value={editData.admissionNumber} onChange={v=>setEditData({...editData,admissionNumber:v})} maxLength={50} filter={v=>v.replace(/[^A-Za-z0-9\-/_.]/g,"").slice(0,50)} editing />
              <EditableField label="SATS Number" value={editData.satsNumber} onChange={v=>setEditData({...editData,satsNumber:v})} maxLength={20} filter={v=>v.replace(/\D/g,"").slice(0,20)} editing />
            </div>
            <div className="flex gap-3 justify-end px-5 py-4 border-t border-gray-100">
              <button onClick={()=>setEditOpen(false)} className="px-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button onClick={saveEditDrudikarana} disabled={savingEdit} className="flex items-center gap-1.5 px-4 py-2 bg-violet-600 text-white rounded-xl text-sm font-semibold hover:bg-violet-700 disabled:opacity-60"><Save className="w-4 h-4" /> {savingEdit?"Saving...":"Save"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Attendance Tab ─────────────────────────────────────────────────────────────
function AttendanceTab({ s }: { s: Student }) {
  const { attendanceRecords } = useSchoolData();

  // All records for this student's class + section
  const records = attendanceRecords
    .filter(r => r.classId === s.class && r.section === s.section)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Build per-record status for this student
  type DayRecord = { date: string; status: "Present"|"Absent"|"Not Marked" };
  const days: DayRecord[] = records.map(r => {
    const entry = r.entries.find(e => e.studentId === s.id);
    return { date: r.date, status: entry ? (entry.status as "Present"|"Absent") : "Not Marked" };
  });

  const present  = days.filter(d => d.status === "Present").length;
  const absent   = days.filter(d => d.status === "Absent").length;
  const total    = days.filter(d => d.status !== "Not Marked").length;
  const pct      = total > 0 ? Math.round((present / total) * 100) : 0;

  // Group by month
  const byMonth: Record<string, DayRecord[]> = {};
  for (const d of days) {
    const key = d.date.slice(0, 7); // "YYYY-MM"
    (byMonth[key] = byMonth[key] || []).push(d);
  }
  const months = Object.keys(byMonth).sort((a,b)=>b.localeCompare(a));

  const monthLabel = (key: string) => {
    const [y, m] = key.split("-");
    const names = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${names[parseInt(m)-1]} ${y}`;
  };
  const dayName = (dateStr: string) => {
    const d = new Date(dateStr + "T00:00:00");
    return ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()];
  };

  if (days.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col items-center py-12">
        <CalendarDays className="w-10 h-10 text-gray-200 mb-3" />
        <p className="text-gray-500 font-semibold text-sm">No attendance records</p>
        <p className="text-gray-400 text-xs mt-1">No attendance has been marked for this student yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {[
          { label:"Total Days",    value: total,    color:"text-blue-600",    bg:"bg-blue-50",    border:"border-blue-100" },
          { label:"Present",       value: present,  color:"text-emerald-600", bg:"bg-emerald-50", border:"border-emerald-100" },
          { label:"Absent",        value: absent,   color:"text-red-600",     bg:"bg-red-50",     border:"border-red-100" },
          { label:"Attendance %",  value: `${pct}%`,color: pct>=75?"text-emerald-600":"text-red-600", bg: pct>=75?"bg-emerald-50":"bg-red-50", border: pct>=75?"border-emerald-100":"border-red-100" },
        ].map(c=>(
          <div key={c.label} className={`${c.bg} border ${c.border} rounded-xl p-3 text-center`}>
            <p className="text-xs text-gray-400 font-semibold mb-1">{c.label}</p>
            <p className={`text-2xl font-black ${c.color}`}>{c.value}</p>
          </div>
        ))}
      </div>

      {/* Attendance bar */}
      {total > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-gray-600">Attendance Rate</span>
            <span className={`text-xs font-black px-2 py-0.5 rounded-full ${pct>=75?"bg-emerald-100 text-emerald-700":"bg-red-100 text-red-700"}`}>
              {pct >= 75 ? "Good Standing" : "Below 75% — Needs Attention"}
            </span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
            <div className={`h-2.5 rounded-full transition-all ${pct>=75?"bg-emerald-500":"bg-red-500"}`} style={{width:`${pct}%`}}/>
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-xs text-gray-400">{present} present</span>
            <span className="text-xs text-gray-400">{absent} absent</span>
          </div>
        </div>
      )}

      {/* Month-by-month breakdown */}
      {months.map(month => {
        const mDays = byMonth[month];
        const mPresent = mDays.filter(d=>d.status==="Present").length;
        const mTotal   = mDays.filter(d=>d.status!=="Not Marked").length;
        const mPct     = mTotal>0 ? Math.round((mPresent/mTotal)*100) : 0;
        return (
          <div key={month} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {/* Month header */}
            <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <span className="text-xs font-bold text-gray-700">{monthLabel(month)}</span>
              <div className="flex items-center gap-3">
                <span className="text-xs text-emerald-600 font-semibold">{mPresent}P</span>
                <span className="text-xs text-red-500 font-semibold">{mTotal-mPresent}A</span>
                <span className={`text-xs font-black px-2 py-0.5 rounded-full ${mPct>=75?"bg-emerald-100 text-emerald-700":"bg-red-100 text-red-700"}`}>{mPct}%</span>
              </div>
            </div>
            {/* Day rows */}
            <div className="divide-y divide-gray-50">
              {mDays.map(d=>(
                <div key={d.date} className="flex items-center gap-3 px-4 py-2">
                  <CalendarDays className="w-3.5 h-3.5 text-gray-300 flex-shrink-0"/>
                  <span className="text-sm text-gray-700 flex-1">
                    {fmtDate(d.date)}
                    <span className="text-xs text-gray-400 ml-1.5">{dayName(d.date)}</span>
                  </span>
                  {d.status === "Present"
                    ? <span className="flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-700"><CheckCircle className="w-3 h-3"/>Present</span>
                    : d.status === "Absent"
                    ? <span className="flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-red-100 text-red-700"><XCircle className="w-3 h-3"/>Absent</span>
                    : <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-gray-100 text-gray-400">Not Marked</span>
                  }
                </div>
              ))}
            </div>
          </div>
        );
      })}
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
          <h3 className="font-black">Parent Login Credentials</h3>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-gray-500">Share this password with the parent now — it will not be shown again.</p>
          <div>
            <p className="text-xs text-gray-400 mb-1">Username (Phone)</p>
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

// ── Main StudentProfile ────────────────────────────────────────────────────────
interface Props { student:Student; onBack:()=>void; fixedAccountant?:string; canEditFees?:boolean; initialTab?:Tab; }

export default function StudentProfile({ student:initialStudent, onBack, fixedAccountant, canEditFees=false, initialTab="profile" }: Props) {
  const { students, updateStudent, generateParentPassword, currentUser } = useSchoolData();
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState<Tab>(initialTab);
  const [saveErr, setSaveErr] = useState<string|null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [revealedCreds, setRevealedCreds] = useState<{ username: string; password: string }|null>(null);
  const s = students.find(st=>st.id===initialStudent.id)??initialStudent;
  const handleUpdate = async (updates: Partial<Student>, reason?: string) => {
    setSaveErr(null);
    try { await updateStudent(s.id, updates, reason); }
    catch (e: any) { setSaveErr(e?.message || "Save failed"); }
  };
  const canManageParentLogin = currentUser.role !== "parent";
  const isTeacherView = currentUser.role === "teacher";
  // a teacher who lands on Fee & Payment (e.g. an old link) is shown the profile instead
  useEffect(() => { if (isTeacherView && activeTab === "fee-payment") setActiveTab("profile"); }, [isTeacherView, activeTab]);
  const handleGenerateParentPassword = async () => {
    const message = s.fatherHasLogin
      ? `Reset ${s.name}'s father's login password? The current password will stop working immediately.`
      : `Generate a login password for ${s.name}'s father's phone number?`;
    if (!(await confirm(message, s.fatherHasLogin ? { danger: true, confirmLabel: "Reset" } : { confirmLabel: "Generate" }))) return;
    setPasswordBusy(true);
    try {
      const creds = await generateParentPassword(s.id);
      setRevealedCreds(creds);
    } catch (e: any) {
      setSaveErr(e?.message || "Could not reset the password");
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* teachers see no fee details at all: no Fee & Payment tab */}
      <button onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors"><ArrowLeft className="w-4 h-4" /> Back to Students</button>
      {canManageParentLogin && s.fatherPhone && (
        <div className="flex flex-wrap items-center gap-2 bg-white border border-gray-100 rounded-xl shadow-sm p-3">
          <span className="text-xs font-semibold text-gray-500 mr-1">Parent Login:</span>
          <button onClick={handleGenerateParentPassword} disabled={passwordBusy}
            className="flex items-center gap-1.5 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-60">
            <KeyRound className="w-3.5 h-3.5" /> {passwordBusy ? "Working…" : s.fatherHasLogin ? "Reset Father's Login" : "Generate Father's Login"}
          </button>
        </div>
      )}
      {revealedCreds && <PasswordRevealModal username={revealedCreds.username} password={revealedCreds.password} onClose={()=>setRevealedCreds(null)} />}
      {saveErr && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-between"><span>⚠ Save failed: {saveErr}</span><button onClick={()=>setSaveErr(null)} className="text-red-400 hover:text-red-600 ml-4 font-bold">✕</button></div>}
      <div className="flex gap-1 bg-white border border-gray-200 rounded-xl p-1 shadow-sm overflow-x-auto">
        {TABS.filter(tab=>(canEditFees||(tab.id!=="receipts"&&tab.id!=="documents")) && !(isTeacherView && tab.id==="fee-payment")).map(tab=>{const Icon=tab.icon;const active=activeTab===tab.id;return(
          <button key={tab.id} onClick={()=>setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex-1 justify-center ${active?"bg-[#0f1e3d] text-white shadow-sm":"text-gray-500 hover:bg-gray-50"}`}>
            <Icon className="w-3.5 h-3.5" />{tab.label}
          </button>
        );})}
      </div>
      {activeTab==="profile"     && <ProfileTab s={s} onUpdate={handleUpdate} canEditFees={canEditFees} />}
      {activeTab==="fee-payment" && !isTeacherView && <FeePaymentTab s={s} onUpdate={handleUpdate} fixedAccountant={fixedAccountant} canEditFees={canEditFees} />}
      {activeTab==="receipts"    && canEditFees && <ReceiptsTab s={s} fixedAccountant={fixedAccountant} />}
      {activeTab==="marks"       && <MarksTab s={s} />}
      {activeTab==="attendance"  && <AttendanceTab s={s} />}
      {activeTab==="documents"   && <DocumentsTab s={s} canEditFees={canEditFees} onUpdate={handleUpdate} />}
    </div>
  );
}
