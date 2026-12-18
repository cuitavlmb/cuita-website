"use client";
import { fmtLocalDateTime } from "@/lib/timestamps";
import { useState, useEffect, useRef } from "react";
import { schoolDate } from "@/config/school.config";
import { Plus, Edit, Trash2, Search, Download, History, ShieldCheck, UserX, UserCheck, Upload } from "lucide-react";
import { useSchoolData, Student, StudentFees, ClassFeeStructure, FeeEdit, calcStudentTotalFee } from "@/context/SuperAdminDataContext";
import DropPointPicker, { DropPointChoice } from "@/components/shared/DropPointPicker";
import { useConfirm } from "@/context/ConfirmContext";
import PersonAvatar, { notifyPhotoUploaded } from "@/components/shared/PersonAvatar";

// Currency inputs: digits only, no decimal point, max 12 digits.
const filterAmount = (v: string) => v.replace(/[^0-9]/g,"").slice(0,12);

export default function StudentManagement() {
  const { students, inactiveStudents, routes, addStudent, updateStudent, deactivateStudent, activateStudent, deleteStudent, loadInactiveStudents, classList } = useSchoolData();
  const [activeTab,        setActiveTab]        = useState<"active"|"inactive">("active");
  const [showAddModal,     setShowAddModal]     = useState(false);
  // Escape closes the Add Student window
  useEffect(() => {
    if (!showAddModal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowAddModal(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showAddModal]);
  const [selectedStudent,  setSelectedStudent]  = useState<Student|null>(null);
  const [searchTerm,       setSearchTerm]       = useState("");
  const [selectedClass,    setSelectedClass]    = useState("All");
  const [selectedSection,  setSelectedSection]  = useState("All");

  useEffect(() => {
    if (activeTab === "inactive") loadInactiveStudents();
  }, [activeTab, loadInactiveStudents]);

  const filterSectionOptions = ["All", ...Array.from(new Set(
    selectedClass === "All"
      ? classList.flatMap(c => c.sections)
      : classList.find(c => c.id === selectedClass)?.sections ?? []
  ))];

  const sourceList = activeTab === "active" ? students : inactiveStudents;
  const filtered = sourceList.filter(s => {
    const q = searchTerm.toLowerCase();
    return (
      (selectedClass==="All" || s.class===selectedClass) &&
      (selectedSection==="All" || s.section===selectedSection) &&
      (!searchTerm || s.name.toLowerCase().includes(q) || s.rollNo.toLowerCase().includes(q))
    );
  });

  const handleDeactivate = (id: number) => { if (confirm("Mark this student inactive? Their record stays in the database and can be restored later, but they will be excluded from all dashboards and totals.")) deactivateStudent(id); };
  const handleActivate = (id: number) => activateStudent(id);
  const handlePermanentDelete = (id: number) => { if (confirm("Permanently delete this student? This cannot be undone and will remove all their fee and history records.")) deleteStudent(id); };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex gap-2 mb-4 border-b border-gray-200">
          <button onClick={()=>setActiveTab("active")}
            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${activeTab==="active" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
            Students
          </button>
          <button onClick={()=>setActiveTab("inactive")}
            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${activeTab==="inactive" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
            Inactive Students
          </button>
        </div>
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div className="flex-1 w-full md:w-auto">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input type="text" placeholder="Search by name or roll number..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <div className="flex gap-2">
            <select value={selectedClass} onChange={e=>setSelectedClass(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="All">All Classes</option>
              {classList.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={selectedSection} onChange={e=>setSelectedSection(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              {filterSectionOptions.map(s=><option key={s} value={s}>{s==="All"?"All Sections":s}</option>)}
            </select>
            {activeTab === "active" && (
              <>
                <button onClick={()=>setShowAddModal(true)} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"><Plus className="w-5 h-5" /><span className="hidden sm:inline">Add Student</span></button>
                <button className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700"><Download className="w-5 h-5" /><span className="hidden sm:inline">Export</span></button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Roll No","SATS No","Student Name","Class","Section","Father Name","Total Fee","Paid","Pending","Actions"].map(h=>(
                  <th key={h} className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filtered.map(student => {
                const totalFee = calcStudentTotalFee(student);
                const pending  = Math.max(0, totalFee - student.feesPaid);
                return (
                  <tr key={student.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{student.rollNo}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{student.satsNumber || "—"}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <PersonAvatar personId={student.studentId} name={student.name} gender={student.gender} size="sm" />
                        <div><div className="text-sm font-medium text-gray-900">{student.name}</div><div className="text-sm text-gray-500">{student.regNo}</div></div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{student.class}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{student.section}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{student.fatherName}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">₹{totalFee.toLocaleString()}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-green-600">₹{student.feesPaid.toLocaleString()}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-red-600">₹{pending.toLocaleString()}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex gap-2">
                        {activeTab === "active" ? (
                          <>
                            <button onClick={()=>setSelectedStudent(student)} className="text-blue-600 hover:text-blue-900" title="Edit"><Edit className="w-5 h-5" /></button>
                            <button onClick={()=>handleDeactivate(student.id)} className="text-amber-600 hover:text-amber-900" title="Mark Inactive"><UserX className="w-5 h-5" /></button>
                          </>
                        ) : (
                          <>
                            <button onClick={()=>handleActivate(student.id)} className="text-green-600 hover:text-green-900" title="Activate"><UserCheck className="w-5 h-5" /></button>
                            <button onClick={()=>handlePermanentDelete(student.id)} className="text-red-600 hover:text-red-900" title="Delete Permanently"><Trash2 className="w-5 h-5" /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <div className="text-center py-12 text-gray-500">{activeTab === "active" ? "No students found" : "No inactive students"}</div>}
      </div>

      {(showAddModal || selectedStudent) && (
        <AddEditStudentModal
          student={selectedStudent}
          routes={routes}
          onClose={()=>{ setShowAddModal(false); setSelectedStudent(null); }}
          onSave={async (data, changes) => {
            if (selectedStudent) {
              await updateStudent(selectedStudent.id, data as Partial<Student>, changes);
              return { id: selectedStudent.id, studentId: selectedStudent.studentId || `STU-${String(selectedStudent.id).padStart(5, "0")}` };
            }
            return addStudent(data as any);
          }}
        />
      )}
    </div>
  );
}

interface ModalProps {
  student: Student|null;
  routes: any[];
  onClose: () => void;
  onSave: (data: Partial<Student>, changes?: string) => Promise<{ id: number; studentId: string } | undefined | void>;
}

// Discount fields: [fees key, display label for feeEdits]
const DISCOUNT_FIELDS: [string, string][] = [
  ["applicationFeeDiscount",    "Application Fee"],
  ["admissionFeeDiscount",      "Admission Fee"],
  ["tuitionFeeDiscount",        "Tuition Fee"],
  ["sportsFeeDiscount",         "Sports Fee"],
  ["examinationFeeDiscount",    "Examination Fee"],
  ["uniformFeeDiscount",        "Uniform Fee"],
  ["culturalActivitiesFeeDiscount","Cultural Activities"],
  ["annualDayFeeDiscount",      "Annual Day"],
  ["booksFeeDiscount",          "Books Fee"],
  ["developmentFeeDiscount",    "Development Fee"],
  ["previousYearPendingDiscount","Prev Year Pending"],
  ["vanFeeDiscount",            "Van Fee"],
  ["hostelFeeDiscount",         "Hostel Fee"],
  ["otherFeeDiscount",          "Other Fee"],
];

export function AddEditStudentModal({ student, routes, onClose, onSave }: ModalProps) {
  const { feeStructures, students, classList, schoolList, academicYear, currentUser, transportRatePerKm, examMarks, attendanceRecords, resetStudentAcademics } = useSchoolData();
  const isSuperAdmin = currentUser.role === "super_admin";
  const confirm = useConfirm();

  // For a new student, predict the next ID from the current max DB id
  const previewStudentId = !student
    ? `STU-${String(students.reduce((m, s) => Math.max(m, s.id), 0) + 1).padStart(5, "0")}`
    : null;
  const now = schoolDate();
  const [formData, setFormData] = useState<Partial<Student>>(student ? { ...student } : {
    rollNo:"", satsNumber:"", penNumber:"", fatherAadhaar:"", otherDetails:"", regNo:"", admissionNumber:"", name:"", class:"", section:"", studentType:"" as any,
    school:schoolList[0]?.name ?? "", dob:"", age:0, gender:"",
    fatherName:"", motherName:"", fatherPhone:"", motherPhone:"",
    admissionYear:academicYear, dateOfAdmission:"",
    fees:{ applicationFee:0,applicationFeeDiscount:0,admissionFee:0,admissionFeeDiscount:0,tuitionFee:0,tuitionFeeDiscount:0,vanFee:0,vanFeeDiscount:0,hostelFee:0,hostelFeeDiscount:0,hostelFromDate:"",hostelToDate:"",sportsFee:0,sportsFeeDiscount:0,examinationFee:0,examinationFeeDiscount:0,uniformFee:0,uniformFeeDiscount:0,culturalActivitiesFee:0,culturalActivitiesFeeDiscount:0,annualDayFee:0,annualDayFeeDiscount:0,booksFee:0,booksFeeDiscount:0,developmentFee:0,developmentFeeDiscount:0,previousYearPending:0,previousYearPendingDiscount:0,otherFee:0,otherFeeDiscount:0 },
    customFees:[], feesPaid:0, hasTransport:false, hasHostel:false, hasNavodaya:false, isRTO:false, transportRouteId:null,
  });

  const [discountReasons,      setDiscountReasons]      = useState<Record<string,string>>({});
  const [discountReasonErrors, setDiscountReasonErrors] = useState<Record<string,boolean>>({});
  const [discountExceedsErrors, setDiscountExceedsErrors] = useState<Record<string,boolean>>({});
  const [saving,    setSaving]    = useState(false);
  const [saveError, setSaveError] = useState<string|null>(null);
  // When the Navodaya flag is toggled for a student who already has academic
  // records, the records are deleted on save (academic stream switch).
  const [purgeAcademics, setPurgeAcademics] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string,string>>({});
  // Result of the last fee-structure lookup — drives the status note in the Fee
  // Structure section so a missing or all-zero structure fails visibly, not silently.
  // Stays null in edit mode, where fees are never auto-loaded.
  const [feeStructureStatus, setFeeStructureStatus] =
    useState<"incomplete"|"missing"|"empty"|"loaded"|null>(student ? null : "incomplete");

  // Photo is optional — can be attached now or added/replaced later from the student's profile.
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
  // Remove: first discards a photo that was only picked (not saved yet); a second press deletes the saved photo of an existing student.
  const handlePhotoRemove = async () => {
    if (photoPreview) { setPhotoFile(null); setPhotoPreview(null); return; }
    if (!student?.studentId) return;
    if (!(await confirm("Remove this student's photo?"))) return;
    try {
      const res = await fetch(`/api/people/photo/${student.studentId}`, { method: "DELETE" });
      if (res.ok) notifyPhotoUploaded(student.studentId);
    } catch { /* offline: nothing was removed */ }
  };

  const fees = formData.fees!;
  const totalFee = formData.fees ? calcStudentTotalFee(formData as any) : 0;

  // Fields driven by the class fee structure lookup — zeroed whenever the
  // school/class/section/type selection changes so stale amounts never linger.
  const clearedStructureFees = (f: StudentFees): StudentFees => ({
    ...f,
    applicationFee: 0, applicationFeeDiscount: 0,
    admissionFee: 0, admissionFeeDiscount: 0,
    tuitionFee: 0, tuitionFeeDiscount: 0,
    sportsFee: 0, sportsFeeDiscount: 0,
    examinationFee: 0, examinationFeeDiscount: 0,
    uniformFee: 0, uniformFeeDiscount: 0,
    culturalActivitiesFee: 0, culturalActivitiesFeeDiscount: 0,
    annualDayFee: 0, annualDayFeeDiscount: 0,
    booksFee: 0, booksFeeDiscount: 0,
    developmentFee: 0, developmentFeeDiscount: 0,
    hostelFee: 0, hostelFeeDiscount: 0,
    otherFee: 0, otherFeeDiscount: 0,
  });

  // Discount reasons/errors keyed to the structure-driven fees are stale once those
  // discounts are zeroed — drop them so they don't resurface on a later discount.
  const structureDiscountKeys = [
    "applicationFeeDiscount","admissionFeeDiscount","tuitionFeeDiscount",
    "sportsFeeDiscount","examinationFeeDiscount","uniformFeeDiscount","culturalActivitiesFeeDiscount",
    "annualDayFeeDiscount","booksFeeDiscount","developmentFeeDiscount","hostelFeeDiscount","otherFeeDiscount",
  ];
  const clearStructureDiscountMeta = () => {
    const strip = <T,>(rec: Record<string, T>): Record<string, T> => {
      const next = { ...rec };
      structureDiscountKeys.forEach(k => delete next[k]);
      return next;
    };
    setDiscountReasons(strip);
    setDiscountReasonErrors(strip);
    setDiscountExceedsErrors(strip);
  };

  // Auto-load fee structure when class/school/studentType/section changes (new student only)
  useEffect(() => {
    if (student) return;
    const school  = formData.school || "";
    const cls     = formData.class  || "";
    const stype   = formData.studentType || "";
    const section = formData.section || "";

    // Used whenever the school/class/section/type selection is incomplete or no matching
    // structure exists, so stale amounts from a previous selection are never left on screen.
    const clearFeeStructureFields = () => setFormData(prev => ({ ...prev, fees: clearedStructureFees(prev.fees!) }));

    if (!school || !cls || !stype) { clearFeeStructureFields(); setFeeStructureStatus("incomplete"); return; } // wait until user has selected all three

    const fs = feeStructures.find((f: ClassFeeStructure) => {
      if (f.school !== school || f.class !== cls || f.studentType !== stype) return false;
      return !f.section || f.section === "";
    });
    if (!fs) { clearFeeStructureFields(); setFeeStructureStatus("missing"); return; } // no applicable fee structure for this combination
    const hasAmounts = [
      fs.applicationFee, fs.admissionFee, fs.tuitionFee,
      fs.sportsFee, fs.examinationFee, fs.uniformFee, fs.culturalActivitiesFee, fs.annualDayFee, fs.booksFee,
      fs.developmentFee, fs.hostelFee, fs.otherFee,
    ].some(v => (v || 0) > 0);
    setFeeStructureStatus(hasAmounts ? "loaded" : "empty");
    setFormData(prev => {
      const prevFees  = prev.fees!;
      const rte       = prev.isRTO || false;
      return {
        ...prev,
        fees: {
          ...prevFees,
          // Application, Admission, Sports, Examination, Uniform, Cultural Activities,
          // Annual Day, Books, Hostel and Other are never RTE-exempt — only Tuition/
          // Development are zeroed for RTE students.
          applicationFee:         fs.applicationFee,
          applicationFeeDiscount: Math.min(prevFees.applicationFeeDiscount || 0, fs.applicationFee),
          admissionFee:           fs.admissionFee || 0,
          admissionFeeDiscount:   Math.min(prevFees.admissionFeeDiscount || 0, fs.admissionFee || 0),
          tuitionFee:             rte ? 0 : fs.tuitionFee,
          tuitionFeeDiscount:     rte ? 0 : Math.min(prevFees.tuitionFeeDiscount || 0, fs.tuitionFee),
          sportsFee:              fs.sportsFee || 0,
          sportsFeeDiscount:      Math.min(prevFees.sportsFeeDiscount || 0, fs.sportsFee || 0),
          examinationFee:         fs.examinationFee || 0,
          examinationFeeDiscount: Math.min(prevFees.examinationFeeDiscount || 0, fs.examinationFee || 0),
          uniformFee:             fs.uniformFee || 0,
          uniformFeeDiscount:     Math.min(prevFees.uniformFeeDiscount || 0, fs.uniformFee || 0),
          culturalActivitiesFee:         fs.culturalActivitiesFee || 0,
          culturalActivitiesFeeDiscount: Math.min(prevFees.culturalActivitiesFeeDiscount || 0, fs.culturalActivitiesFee || 0),
          annualDayFee:           fs.annualDayFee || 0,
          annualDayFeeDiscount:   Math.min(prevFees.annualDayFeeDiscount || 0, fs.annualDayFee || 0),
          booksFee:               fs.booksFee || 0,
          booksFeeDiscount:       Math.min(prevFees.booksFeeDiscount || 0, fs.booksFee || 0),
          developmentFee:         rte ? 0 : fs.developmentFee,
          developmentFeeDiscount: rte ? 0 : Math.min(prevFees.developmentFeeDiscount || 0, fs.developmentFee),
          // Hostel is now a flat per-class default (like every other category) —
          // no more rate × month-count calculation.
          hostelFee:              fs.hostelFee || 0,
          hostelFeeDiscount:      Math.min(prevFees.hostelFeeDiscount || 0, fs.hostelFee || 0),
          otherFee:               fs.otherFee || 0,
          otherFeeDiscount:       Math.min(prevFees.otherFeeDiscount || 0, fs.otherFee || 0),
        },
      };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.class, formData.school, formData.studentType, formData.section, formData.isRTO]);

  const handleClassChange = (cls: string) => {
    // Van fee is purely distance-based (route stop km × rate) — it no longer
    // varies by class, so changing class leaves the already-computed vanFee alone.
    // Navodaya is only valid for classes 4 & 5 — clear the flag otherwise.
    const navodayaAllowed = cls === "4" || cls === "5";
    setFormData(prev => ({ ...prev, class: cls, section: "", studentType: "" as any,
      hasNavodaya: navodayaAllowed ? prev.hasNavodaya : false,
      fees: student ? prev.fees! : clearedStructureFees(prev.fees!) }));
    if (!student) clearStructureDiscountMeta();
  };

  const handleSectionChange = (section: string) => {
    setFormData(prev => ({ ...prev, section, studentType: "" as any,
      fees: student ? prev.fees : clearedStructureFees(prev.fees!) }));
    if (!student) clearStructureDiscountMeta();
  };

  // Whether the student being edited already has marks or attendance on record.
  const studentHasAcademicRecords = !!student && (
    examMarks.some(m => m.studentId === student.id) ||
    attendanceRecords.some(r => r.entries.some(e => e.studentId === student.id))
  );

  // Toggling the Navodaya flag switches the student's academic stream. If they
  // already have marks/attendance, warn and (on confirm) schedule deletion on save.
  const savedNavodaya = student?.hasNavodaya ?? false;
  const toggleNavodaya = async (checked: boolean) => {
    if (checked !== savedNavodaya && studentHasAcademicRecords) {
      const ok = await confirm(
        "This student has marks and attendance details. Are you OK to proceed? If yes, all these details will be deleted and the student will continue with Navodaya academics.",
        { title: checked ? "Enable Navodaya?" : "Disable Navodaya?", danger: true, confirmLabel: "Delete & Proceed" }
      );
      if (!ok) return; // leave the checkbox unchanged
      setPurgeAcademics(true);
    } else {
      // Reverting to the saved value cancels any scheduled purge.
      setPurgeAcademics(false);
    }
    setFormData(prev => ({ ...prev, hasNavodaya: checked }));
  };

  // Drop point first: the chosen village decides the route (and bus/driver); van fee = distance × rate.
  const handleDropPointChange = (c: DropPointChoice) => {
    const vanFee = c.dropVillageId ? Math.round(c.distanceKm * transportRatePerKm) : 0;
    setFormData(prev => ({ ...prev, dropVillageId: c.dropVillageId, dropPoint: c.dropPoint, transportRouteId: c.transportRouteId, fees: { ...prev.fees!, vanFee } }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    if (formData.hasTransport && !formData.dropPoint) { setSaveError("Choose the student's drop point (village) for transport."); return; }

    // Validate: required text fields filled, phone numbers exactly 10 digits (if provided)
    const newFieldErrors: Record<string,string> = {};
    let hasFieldError = false;
    const setErr = (field: string, msg: string) => { newFieldErrors[field] = msg; hasFieldError = true; };
    if ((formData.name||"").trim()==="") setErr("name","Student Name is required");
    const today = schoolDate();
    if ((formData.dob||"") < "1900-01-01" || (formData.dob||"") > today) setErr("dob","Enter a valid date of birth");
    if ((formData.fatherName||"").trim()==="") setErr("fatherName","Father's Name is required");
    (["fatherPhone","motherPhone"] as const).forEach(field => {
      const v = (formData as any)[field] || "";
      if (field==="fatherPhone" && v.trim()==="") { setErr(field,"Father's Phone is required"); return; }
      if (v.length > 0 && v.length !== 10) setErr(field,"Enter exactly 10 digits");
    });
    const digitsOf = (v: unknown) => String(v ?? "").replace(/\D/g,"");
    const aDigits = digitsOf(formData.aadhaar);
    if (aDigits.length > 0 && aDigits.length !== 12) setErr("aadhaar","Enter all 12 digits (XXXX-XXXX-XXXX)");
    const faDigits = digitsOf(formData.fatherAadhaar);
    if (faDigits.length > 0 && faDigits.length !== 12) setErr("fatherAadhaar","Enter all 12 digits (XXXX-XXXX-XXXX)");
    const pin = String(formData.pincode ?? "");
    if (pin.length > 0 && pin.length !== 6) setErr("pincode","Enter all 6 digits");
    if (hasFieldError) {
      setFieldErrors(newFieldErrors);
      setSaveError("Please fix the highlighted fields.");
      return;
    }

    const now = new Date().toISOString();
    const editedBy = currentUser.name;

    // Validate: no discount may exceed its fee amount
    const FEE_DISC_PAIRS: [string, string][] = [
      ["applicationFee","applicationFeeDiscount"],["admissionFee","admissionFeeDiscount"],
      ["tuitionFee","tuitionFeeDiscount"],["developmentFee","developmentFeeDiscount"],
      ["sportsFee","sportsFeeDiscount"],["examinationFee","examinationFeeDiscount"],
      ["uniformFee","uniformFeeDiscount"],["culturalActivitiesFee","culturalActivitiesFeeDiscount"],
      ["annualDayFee","annualDayFeeDiscount"],["booksFee","booksFeeDiscount"],
      ["previousYearPending","previousYearPendingDiscount"],
      ["vanFee","vanFeeDiscount"],["hostelFee","hostelFeeDiscount"],["otherFee","otherFeeDiscount"],
    ];
    const exceedsErrors: Record<string,boolean> = {};
    let hasExceedsError = false;
    FEE_DISC_PAIRS.forEach(([fk,dk])=>{
      if(((fees as any)[dk]||0)>((fees as any)[fk]||0)){exceedsErrors[dk]=true;hasExceedsError=true;}
    });
    if(hasExceedsError){setDiscountExceedsErrors(exceedsErrors);return;}

    // Validate: each non-zero / changed discount must have its own reason
    let hasValidationError = false;
    const errors: Record<string,boolean> = {};
    DISCOUNT_FIELDS.forEach(([key]) => {
      const newVal = (fees as any)[key] || 0;
      const oldVal = student ? ((student.fees as any)[key] || 0) : 0;
      const needsReason = !student ? newVal > 0 : newVal !== oldVal;
      if (needsReason && !discountReasons[key]?.trim()) {
        errors[key] = true;
        hasValidationError = true;
      }
    });
    if (hasValidationError) { setDiscountReasonErrors(errors); return; }

    // Build feeEdits per-field
    const existingEdits: FeeEdit[] = student?.feeEdits ?? [];
    const newEdits: FeeEdit[] = [];
    DISCOUNT_FIELDS.forEach(([key, label]) => {
      const newVal = (fees as any)[key] || 0;
      const oldVal = student ? ((student.fees as any)[key] || 0) : 0;
      const reason = discountReasons[key]?.trim() || "";
      if (reason && (newVal !== oldVal || (!student && newVal > 0))) {
        newEdits.push({ timestamp: now, editedBy, field: `${label} Discount`, oldValue: oldVal, newValue: newVal, reason });
      }
    });
    const feeEdits = [...existingEdits, ...newEdits];

    let changes: string | undefined;
    if (student) {
      const ch: string[] = [];
      if (formData.name !== student.name) ch.push(`Name: "${student.name}" → "${formData.name}"`);
      if (formData.class !== student.class) ch.push(`Class: ${student.class} → ${formData.class}`);
      if (formData.section !== student.section) ch.push(`Section: ${student.section} → ${formData.section}`);
      if (formData.studentType !== student.studentType) ch.push(`Student Type: "${student.studentType}" → "${formData.studentType}"`);
      changes = ch.join("; ") || "Profile updated";
    }

    setSaving(true);
    try {
      const result = await onSave({
        ...formData,
        applicationFee: fees.applicationFee, applicationFeeDiscount: fees.applicationFeeDiscount,
        admissionFee: fees.admissionFee, admissionFeeDiscount: fees.admissionFeeDiscount,
        tuitionFee: fees.tuitionFee, tuitionFeeDiscount: fees.tuitionFeeDiscount,
        vanFee: fees.vanFee, vanFeeDiscount: fees.vanFeeDiscount,
        hostelFee: fees.hostelFee, hostelFeeDiscount: fees.hostelFeeDiscount,
        hostelFromDate: fees.hostelFromDate, hostelToDate: fees.hostelToDate,
        sportsFee: fees.sportsFee, sportsFeeDiscount: fees.sportsFeeDiscount,
        examinationFee: fees.examinationFee, examinationFeeDiscount: fees.examinationFeeDiscount,
        uniformFee: fees.uniformFee, uniformFeeDiscount: fees.uniformFeeDiscount,
        culturalActivitiesFee: fees.culturalActivitiesFee, culturalActivitiesFeeDiscount: fees.culturalActivitiesFeeDiscount,
        annualDayFee: fees.annualDayFee, annualDayFeeDiscount: fees.annualDayFeeDiscount,
        booksFee: fees.booksFee, booksFeeDiscount: fees.booksFeeDiscount,
        developmentFee: fees.developmentFee, developmentFeeDiscount: fees.developmentFeeDiscount,
        previousYearPending: fees.previousYearPending, previousYearPendingDiscount: fees.previousYearPendingDiscount,
        otherFee: fees.otherFee, otherFeeDiscount: fees.otherFeeDiscount,
        feeEdits,
      } as any, changes);

      // Academic-stream switch: delete the student's old marks/attendance.
      if (student && purgeAcademics) {
        await resetStudentAcademics(student.id);
      }

      const targetStudentId = student?.studentId || result?.studentId;
      if (photoFile && targetStudentId) {
        const photoForm = new FormData();
        photoForm.append("file", photoFile);
        const photoRes = await fetch(`/api/people/photo/${targetStudentId}`, { method: "POST", body: photoForm });
        if (!photoRes.ok) {
          setSaveError("Student saved, but the photo upload failed. You can add it later from the student's profile.");
          setSaving(false);
          return;
        }
        notifyPhotoUploaded(targetStudentId);
      }
      onClose();
    } catch (err: any) {
      setSaveError(err.message || "Failed to save student. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const classOptions = classList;
  const sectionOptions = classList.find(c => c.id === formData.class)?.sections ?? [];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-800">{student?"Edit Student":"Add New Student"}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><Plus className="w-6 h-6 rotate-45" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Basic Info */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Basic Information</h3>
            <div className="grid md:grid-cols-3 gap-4">
              {/* Student ID — non-editable, DB-generated */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Student ID {!student && <span className="text-xs text-gray-400 font-normal">(preview)</span>}
                </label>
                <input
                  type="text"
                  value={student ? (student.studentId || `STU-${String(student.id).padStart(5, "0")}`) : previewStudentId || ""}
                  readOnly
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-600 font-mono cursor-not-allowed" />
              </div>
              {/* Roll Number — optional, alphanumeric + common ID separators (-, /, _, .), max 50 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Roll Number</label>
                <input type="text" value={formData.rollNo||""} maxLength={50}
                  onChange={e=>setFormData({...formData,rollNo:e.target.value.replace(/[^A-Za-z0-9\-/_.]/g,"").slice(0,50)})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              {/* SATS Number — optional government student ID, digits only, max 20 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">SATS Number</label>
                <input type="text" inputMode="numeric" value={formData.satsNumber||""} maxLength={20}
                  onChange={e=>setFormData({...formData,satsNumber:e.target.value.replace(/\D/g,"").slice(0,20)})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              {/* PEN Number (Permanent Education Number) — optional, digits only, max 11 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">PEN Number</label>
                <input type="text" inputMode="numeric" value={formData.penNumber||""} maxLength={11}
                  onChange={e=>setFormData({...formData,penNumber:e.target.value.replace(/\D/g,"").slice(0,11)})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Father&apos;s Aadhaar Number <span className="text-xs text-gray-400 font-normal">(optional)</span></label>
                <input type="text" inputMode="numeric" placeholder="XXXX-XXXX-XXXX" value={formData.fatherAadhaar||""} maxLength={14}
                  onChange={e=>{const d=e.target.value.replace(/\D/g,"").slice(0,12);setFormData({...formData,fatherAadhaar:[d.slice(0,4),d.slice(4,8),d.slice(8,12)].filter(Boolean).join("-")});}}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                {(formData.fatherAadhaar||"").replace(/\D/g,"").length>0 && (formData.fatherAadhaar||"").replace(/\D/g,"").length!==12 && <p className="text-xs text-red-600 mt-1">Enter all 12 digits (XXXX-XXXX-XXXX)</p>}
              </div>
              {/* Other details — optional free text, max 500 */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Other Details</label>
                <textarea value={formData.otherDetails||""} maxLength={500} rows={2}
                  onChange={e=>setFormData({...formData,otherDetails:e.target.value.slice(0,500)})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
              </div>
              {/* Registration Number — optional, alphanumeric + common ID separators, max 50 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Registration Number</label>
                <input type="text" value={formData.regNo||""} maxLength={50}
                  onChange={e=>setFormData({...formData,regNo:e.target.value.replace(/[^A-Za-z0-9\-/_.]/g,"").slice(0,50)})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              {/* Admission Number — optional, alphanumeric + common ID separators, max 50 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Admission Number</label>
                <input type="text" value={formData.admissionNumber||""} maxLength={50}
                  onChange={e=>setFormData({...formData,admissionNumber:e.target.value.replace(/[^A-Za-z0-9\-/_.]/g,"").slice(0,50)})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              {/* Student Name — required, letters + applicable special chars, max 72 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Student Name *</label>
                <input type="text" value={formData.name||""} maxLength={72}
                  onChange={e=>{
                    setFormData({...formData,name:e.target.value.replace(/[^\p{L}\p{M}\s.'-]/gu,"").slice(0,72)});
                    if (fieldErrors.name) setFieldErrors({...fieldErrors,name:""});
                  }}
                  onBlur={e=>setFieldErrors({...fieldErrors,name: e.target.value.trim()===""?"Student Name is required":""})}
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${fieldErrors.name ? "border-red-400 focus:ring-red-400" : "border-gray-300 focus:ring-blue-500"}`} />
                {fieldErrors.name && <p className="text-red-500 text-xs mt-1">{fieldErrors.name}</p>}
              </div>
              {/* Photo — optional, can be added/replaced later from the student's profile */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Photo</label>
                <div className="flex items-center gap-3">
                  {photoPreview ? (
                    <img src={photoPreview} alt="Preview" className="w-12 h-12 rounded-full object-cover flex-shrink-0" />
                  ) : (
                    <PersonAvatar personId={student?.studentId} name={formData.name || "?"} gender={formData.gender} size="sm" />
                  )}
                  <button type="button" onClick={()=>photoInputRef.current?.click()}
                    className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                    <Upload className="w-3.5 h-3.5" />{photoPreview || student?.studentId ? "Replace" : "Upload"}
                  </button>
                  {(photoPreview || student?.studentId) && (
                    <button type="button" onClick={handlePhotoRemove}
                      className="flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />Remove
                    </button>
                  )}
                  <input ref={photoInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handlePhotoPicked} />
                </div>
              </div>
              {/* Class */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Class *</label>
                <select value={formData.class||""}
                  onChange={e=>handleClassChange(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">Select Class</option>
                  {classOptions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              {/* Section */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Section *</label>
                <select value={formData.section||""} onChange={e=>handleSectionChange(e.target.value)}
                  required disabled={!formData.class}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed">
                  <option value="">{formData.class ? "Select Section" : "Select Class first"}</option>
                  {sectionOptions.map(s=><option key={s}>{s}</option>)}
                </select>
              </div>
              {/* Student Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Student Type</label>
                <select value={formData.studentType||""} onChange={e=>setFormData({...formData,studentType:e.target.value as any})}
                  required disabled={!formData.section}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed">
                  <option value="">{formData.section ? "Select Type" : "Select Section first"}</option>
                  <option value="Regular">Regular</option>
                  <option value="New Admission">New Admission</option>
                </select>
              </div>
              {/* Date of Admission — shown only when Student Type is Regular */}
              {formData.studentType === "Regular" && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date of Admission *</label>
                  <input type="date" value={formData.dateOfAdmission||""} required
                    onChange={e=>setFormData({...formData,dateOfAdmission:e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              )}
              {/* DOB — bounded to a plausible range; browsers can otherwise accept absurd typed years (e.g. 275760) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">DOB *</label>
                <input type="date" value={formData.dob||""} min="1900-01-01" max={now} required
                  onChange={e=>{
                    setFormData({...formData,dob:e.target.value});
                    if (fieldErrors.dob) setFieldErrors({...fieldErrors,dob:""});
                  }}
                  onBlur={e=>setFieldErrors({...fieldErrors,dob: (e.target.value && (e.target.value < "1900-01-01" || e.target.value > now)) ? "Enter a valid date of birth" : ""})}
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${fieldErrors.dob ? "border-red-400 focus:ring-red-400" : "border-gray-300 focus:ring-blue-500"}`} />
                {fieldErrors.dob && <p className="text-red-500 text-xs mt-1">{fieldErrors.dob}</p>}
              </div>
              {/* Gender */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Gender *</label>
                <select value={formData.gender||""} onChange={e=>setFormData({...formData,gender:e.target.value})}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">Select Gender</option>
                  <option>Male</option><option>Female</option><option>Other</option>
                </select>
              </div>
              {/* Student Aadhaar — optional, 12 digits shown as XXXX-XXXX-XXXX (same as the profile edit form) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Aadhaar Number <span className="text-xs text-gray-400 font-normal">(optional)</span></label>
                <input type="text" inputMode="numeric" placeholder="XXXX-XXXX-XXXX" value={formData.aadhaar||""} maxLength={14}
                  onChange={e=>{const d=e.target.value.replace(/\D/g,"").slice(0,12);setFormData({...formData,aadhaar:[d.slice(0,4),d.slice(4,8),d.slice(8,12)].filter(Boolean).join("-")});if (fieldErrors.aadhaar) setFieldErrors({...fieldErrors,aadhaar:""});}}
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${fieldErrors.aadhaar ? "border-red-400 focus:ring-red-400" : "border-gray-300 focus:ring-blue-500"}`} />
                {fieldErrors.aadhaar && <p className="text-red-500 text-xs mt-1">{fieldErrors.aadhaar}</p>}
              </div>
              {/* Caste category — optional, letters/digits/spaces, max 50 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Caste Category</label>
                <input type="text" value={formData.caste||""} maxLength={50}
                  onChange={e=>setFormData({...formData,caste:e.target.value.replace(/[^A-Za-z0-9 ]/g,"").slice(0,50)})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
          </div>

          {/* Parent Info */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Parent Information</h3>
            <div className="grid md:grid-cols-2 gap-4">
              {[["Father's Name (Guardian/Caretaker if applicable) *","fatherName"],["Father's Phone *","fatherPhone"],["Mother's Name","motherName"],["Mother's Phone","motherPhone"]].map(([lbl,field])=>{
                const isPhone = field.toLowerCase().includes("phone");
                const isRequired = lbl.includes("*");
                const error = fieldErrors[field];
                return (
                  <div key={field}><label className="block text-sm font-medium text-gray-700 mb-1">{lbl}</label>
                    <input type="text" value={(formData as any)[field]||""}
                      maxLength={isPhone?10:72}
                      inputMode={isPhone?"numeric":undefined}
                      onChange={e=>{
                        const v = isPhone
                          ? e.target.value.replace(/[^0-9]/g,"").slice(0,10)
                          : e.target.value.replace(/[^\p{L}\p{M}\s.'-]/gu,"").slice(0,72);
                        setFormData({...formData,[field]:v});
                        if (fieldErrors[field]) setFieldErrors({...fieldErrors,[field]:""});
                      }}
                      onBlur={e=>{
                        const v = e.target.value;
                        let msg = "";
                        if (isPhone) { if (v.length>0 && v.length!==10) msg = "Enter exactly 10 digits"; }
                        if (isRequired && v.trim()==="") msg = `${lbl.replace(" *","").replace(/\s*\(.*?\)/,"")} is required`;
                        setFieldErrors({...fieldErrors,[field]:msg});
                      }}
                      className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${error ? "border-red-400 focus:ring-red-400" : "border-gray-300 focus:ring-blue-500"}`} />
                    {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Address — optional, same fields and filters as the profile edit form */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Address</h3>
            <div className="grid md:grid-cols-2 gap-4">
              {([["Village","village"],["Taluk","taluk"],["City / District","city"]] as const).map(([lbl,field])=>(
                <div key={field}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{lbl}</label>
                  <input type="text" value={(formData as any)[field]||""} maxLength={50}
                    onChange={e=>setFormData({...formData,[field]:e.target.value.replace(/[^A-Za-z0-9\s.,'-]/g,"").slice(0,50)})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Pincode</label>
                <input type="text" inputMode="numeric" value={formData.pincode||""} maxLength={6}
                  onChange={e=>{setFormData({...formData,pincode:e.target.value.replace(/[^0-9]/g,"").slice(0,6)});if (fieldErrors.pincode) setFieldErrors({...fieldErrors,pincode:""});}}
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 ${fieldErrors.pincode ? "border-red-400 focus:ring-red-400" : "border-gray-300 focus:ring-blue-500"}`} />
                {fieldErrors.pincode && <p className="text-red-500 text-xs mt-1">{fieldErrors.pincode}</p>}
              </div>
            </div>
          </div>

          {/* Fee Structure */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-1">Fee Structure</h3>
            {/* Lookup status — a missing or all-zero structure must be visible, not a silent ₹0 */}
            {feeStructureStatus && (() => {
              const comboLabel = [
                formData.class ? (classList.find(c => c.id === formData.class)?.name ?? formData.class) : "",
                formData.section,
                formData.studentType,
              ].filter(Boolean).join(" · ");
              switch (feeStructureStatus) {
                case "incomplete": return (
                  <p className="text-xs text-blue-600 mb-4 bg-blue-50 rounded px-3 py-1.5">Select Class, Section and Student Type above to auto-load the fee structure. You can override the amounts below.</p>
                );
                case "missing": return (
                  <p className="text-xs text-amber-800 mb-4 bg-amber-50 border border-amber-200 rounded px-3 py-1.5">⚠ No fee structure is defined for {comboLabel}. Enter the amounts manually below, or add this structure in Fee Structure Management.</p>
                );
                case "empty": return (
                  <p className="text-xs text-amber-800 mb-4 bg-amber-50 border border-amber-200 rounded px-3 py-1.5">⚠ The fee structure for {comboLabel} has no amounts configured yet (all ₹0). Update it in Fee Structure Management, or enter the amounts manually below.</p>
                );
                case "loaded": return (
                  <p className="text-xs text-emerald-700 mb-4 bg-emerald-50 border border-emerald-200 rounded px-3 py-1.5">✓ Fees auto-loaded from the fee structure for {comboLabel}. You can override them below.</p>
                );
              }
            })()}
            <div className="space-y-2">
              {([
                ["Application Fee",    "applicationFee",       "applicationFeeDiscount"],
                ["Admission Fee",      "admissionFee",         "admissionFeeDiscount"],
                ["Tuition Fee",        "tuitionFee",           "tuitionFeeDiscount"],
                ["Sports Fee",         "sportsFee",            "sportsFeeDiscount"],
                ["Examination Fee",    "examinationFee",       "examinationFeeDiscount"],
                ["Uniform Fee",        "uniformFee",           "uniformFeeDiscount"],
                ["Cultural Activities","culturalActivitiesFee","culturalActivitiesFeeDiscount"],
                ["Annual Day",         "annualDayFee",         "annualDayFeeDiscount"],
                ["Books Fee",          "booksFee",             "booksFeeDiscount"],
                ["Development Fee",    "developmentFee",       "developmentFeeDiscount"],
                ["Prev. Year Pending", "previousYearPending",  "previousYearPendingDiscount"],
                ["Other Fee",          "otherFee",             "otherFeeDiscount"],
              ] as [string, keyof typeof fees, string][]).map(([label, feeKey, discKey]) => {
                const discVal = (fees as any)[discKey] || 0;
                const hasDiscount = discVal > 0;
                const needsReason = !student ? hasDiscount : discVal !== ((student?.fees as any)[discKey] || 0);
                return (
                  <div key={feeKey} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                    <p className="text-sm font-semibold text-gray-700 mb-2">{label}</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">Fee Amount (₹)</label>
                        <input type="text" inputMode="numeric" value={(fees as any)[feeKey]||0}
                          onChange={e=>setFormData({...formData,fees:{...fees,[feeKey]:Number(filterAmount(e.target.value))}})}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white" />
                      </div>
                      <div>
                        <label className="block text-xs text-emerald-700 mb-1">Discount (₹)</label>
                        <input type="text" inputMode="numeric" value={discVal}
                          onChange={e=>{setFormData({...formData,fees:{...fees,[discKey]:Number(filterAmount(e.target.value))}});setDiscountExceedsErrors(p=>({...p,[discKey]:false}));}}
                          onBlur={e=>{const feeAmt=(fees as any)[feeKey]||0;if(Number(e.target.value)>feeAmt)setDiscountExceedsErrors(p=>({...p,[discKey]:true}));}}
                          className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${discountExceedsErrors[discKey]?"border-red-400 bg-red-50 focus:ring-red-400":"border-emerald-300 bg-emerald-50 focus:ring-emerald-400"}`} />
                        {discountExceedsErrors[discKey]&&<p className="text-red-600 text-xs mt-0.5">⚠ Discount cannot exceed fee amount (₹{((fees as any)[feeKey]||0).toLocaleString("en-IN")}).</p>}
                      </div>
                    </div>
                    {hasDiscount && (
                      <div className="mt-2">
                        <label className={`block text-xs mb-1 font-semibold flex items-center gap-1 ${discountReasonErrors[discKey] ? "text-red-600" : "text-amber-700"}`}>
                          <ShieldCheck className="w-3 h-3" /> Reason for Discount <span className="text-red-500">*</span>
                        </label>
                        <input
                          value={discountReasons[discKey]||""}
                          onChange={e=>{ setDiscountReasons(p=>({...p,[discKey]:e.target.value})); setDiscountReasonErrors(p=>({...p,[discKey]:false})); }}
                          placeholder="e.g. Merit scholarship, Staff ward, RTE concession…"
                          className={`w-full px-3 py-1.5 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 ${discountReasonErrors[discKey] ? "border-red-400 bg-red-50" : "border-amber-300 bg-amber-50"}`}
                        />
                        {discountReasonErrors[discKey] && <p className="text-red-600 text-xs mt-0.5">⚠ Reason required for this discount.</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Hostel */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Hostel</h3>
            <label className="flex items-center gap-2 mb-4">
              <input type="checkbox" checked={formData.hasHostel||false} onChange={e=>setFormData({...formData,hasHostel:e.target.checked})} className="w-4 h-4" />
              <span className="text-sm font-medium text-gray-700">Student Stays in Hostel</span>
            </label>
            {formData.hasHostel && (
              <div className="border border-gray-200 rounded-lg p-3 bg-gray-50 max-w-md">
                <p className="text-sm font-semibold text-gray-700 mb-2">Hostel Fee</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Fee Amount (₹)</label>
                    <input type="text" inputMode="numeric" value={fees.hostelFee||0}
                      onChange={e=>setFormData({...formData,fees:{...fees,hostelFee:Number(filterAmount(e.target.value))}})}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white" />
                  </div>
                  <div>
                    <label className="block text-xs text-emerald-700 mb-1">Discount (₹)</label>
                    <input type="text" inputMode="numeric" value={fees.hostelFeeDiscount||0}
                      onChange={e=>{setFormData({...formData,fees:{...fees,hostelFeeDiscount:Number(filterAmount(e.target.value))}});setDiscountExceedsErrors(p=>({...p,hostelFeeDiscount:false}));}}
                      onBlur={e=>{const feeAmt=fees.hostelFee||0;if(Number(e.target.value)>feeAmt)setDiscountExceedsErrors(p=>({...p,hostelFeeDiscount:true}));}}
                      className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${discountExceedsErrors.hostelFeeDiscount?"border-red-400 bg-red-50 focus:ring-red-400":"border-emerald-300 bg-emerald-50 focus:ring-emerald-400"}`} />
                    {discountExceedsErrors.hostelFeeDiscount && <p className="text-red-600 text-xs mt-0.5">⚠ Discount cannot exceed fee amount (₹{(fees.hostelFee||0).toLocaleString("en-IN")}).</p>}
                  </div>
                </div>
                {(fees.hostelFeeDiscount||0) > 0 && (
                  <div className="mt-2">
                    <label className={`block text-xs mb-1 font-semibold flex items-center gap-1 ${discountReasonErrors.hostelFeeDiscount ? "text-red-600" : "text-amber-700"}`}>
                      <ShieldCheck className="w-3 h-3" /> Reason for Discount <span className="text-red-500">*</span>
                    </label>
                    <input
                      value={discountReasons.hostelFeeDiscount||""}
                      onChange={e=>{ setDiscountReasons(p=>({...p,hostelFeeDiscount:e.target.value})); setDiscountReasonErrors(p=>({...p,hostelFeeDiscount:false})); }}
                      placeholder="e.g. Merit scholarship, Staff ward, RTE concession…"
                      className={`w-full px-3 py-1.5 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 ${discountReasonErrors.hostelFeeDiscount ? "border-red-400 bg-red-50" : "border-amber-300 bg-amber-50"}`}
                    />
                    {discountReasonErrors.hostelFeeDiscount && <p className="text-red-600 text-xs mt-0.5">⚠ Reason required for this discount.</p>}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Navodaya — only for classes 4 & 5 */}
          {(formData.class === "4" || formData.class === "5") && (
            <div>
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Navodaya</h3>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={formData.hasNavodaya||false} onChange={e=>toggleNavodaya(e.target.checked)} className="w-4 h-4" />
                <span className="text-sm font-medium text-gray-700">Navodaya student — follows Navodaya academics (fees stay with the current class)</span>
              </label>
              {formData.hasNavodaya && (
                <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 max-w-xl">
                  Academics (subjects, exams, marks, results, hall tickets &amp; attendance) will follow the Navodaya class. Fees remain on Class {formData.class}.
                </p>
              )}
            </div>
          )}

          {/* Transport */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Transport</h3>
            <label className="flex items-center gap-2 mb-4">
              <input type="checkbox" checked={formData.hasTransport||false} onChange={e=>setFormData({...formData,hasTransport:e.target.checked,fees:{...fees,vanFee:e.target.checked?(fees.vanFee||0):0}})} className="w-4 h-4" />
              <span className="text-sm font-medium text-gray-700">Uses School Transport</span>
            </label>
            {formData.hasTransport && (
              <div className="grid md:grid-cols-3 gap-4">
                {/* Drop point first — the route, bus and driver follow from it */}
                <div className="md:col-span-2">
                  <DropPointPicker dropVillageId={formData.dropVillageId} dropPoint={formData.dropPoint} onChange={handleDropPointChange} />
                </div>
                {/* Van fee — auto-filled, editable */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Van Fee (₹)</label>
                  <input type="text" inputMode="numeric" value={fees.vanFee||0}
                    onChange={e=>setFormData({...formData,fees:{...fees,vanFee:Number(filterAmount(e.target.value))}})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
            )}
          </div>

          {/* Fee Summary */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Fee Summary</h3>
            <div className="bg-blue-50 p-4 rounded-lg inline-block">
              <p className="text-sm text-gray-600 mb-1">Total Fee</p>
              <p className="text-2xl font-bold text-blue-600">₹{totalFee.toLocaleString()}</p>
            </div>
          </div>

          {/* RTE */}
          <div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={formData.isRTO||false} className="w-4 h-4"
                onChange={async e => {
                  const rte = e.target.checked;
                  if (rte && !(await confirm("Entered all fee details get cleared except Transportation and Hostel fee. Are you sure?", { danger: true }))) {
                    return;
                  }
                  setFormData(prev => ({
                    ...prev,
                    isRTO: rte,
                    fees: rte ? {
                      ...prev.fees!,
                      tuitionFee: 0, tuitionFeeDiscount: 0,
                      developmentFee: 0, developmentFeeDiscount: 0,
                      previousYearPending: 0, previousYearPendingDiscount: 0,
                    } : prev.fees!,
                  }));
                  if (rte) setDiscountReasons(p => {
                    const n = { ...p };
                    ["tuitionFeeDiscount","developmentFeeDiscount","previousYearPendingDiscount"].forEach(k => delete n[k]);
                    return n;
                  });
                }}
              />
              <span className="text-sm font-medium text-gray-700">RTE (Right to Education) Student</span>
            </label>
            {formData.isRTO && (
              <p className="text-xs text-amber-700 mt-1.5 ml-6 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                RTE applied — Tuition, Development and Prev. Year fees set to ₹0. Application, Van and Hostel fees unchanged.
              </p>
            )}
          </div>

          {isSuperAdmin && student?.editHistory && student.editHistory.length > 0 && (
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-3"><History className="w-5 h-5 text-blue-600" /><h3 className="text-base font-semibold text-gray-800">Edit History</h3></div>
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {[...student.editHistory].reverse().map((entry,i) => (
                  <div key={i} className="bg-white rounded-lg border border-blue-100 p-3">
                    <div className="flex justify-between mb-1"><span className="text-xs font-semibold text-blue-700">{entry.editedBy}</span><span className="text-xs text-gray-400">{fmtLocalDateTime(entry.timestamp)}</span></div>
                    <p className="text-xs text-gray-700 bg-blue-50 rounded p-2">{entry.changes}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {saveError && (
            <div className="bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 text-sm text-rose-700 flex items-center justify-between">
              <span><strong>Error:</strong> {saveError}</span>
              <button type="button" onClick={() => setSaveError(null)} className="text-rose-400 hover:text-rose-600 ml-3">✕</button>
            </div>
          )}
          <div className="flex gap-4 justify-end pt-4 border-t border-gray-200">
            <button type="button" onClick={onClose} disabled={saving} className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving}
              className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-70">
              {saving && <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />}
              {saving ? (student ? "Updating…" : "Adding…") : (student ? "Update Student" : "Add Student")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
