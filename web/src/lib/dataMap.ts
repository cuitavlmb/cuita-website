// Turns the rows the API sends (snake_case columns) into the objects the screens, the PDFs and the app use.
// Plain functions with no React in them, so API routes can build the same objects as the browser.

import type { Student, StudentExamMark, SubjectMark, AttendanceRecord, AttendanceEntry } from "@/context/SuperAdminDataContext";

export function snake2camel(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const camel = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
      out[camel] = snake2camel(v as Record<string, unknown>);
    } else if (Array.isArray(v)) {
      out[camel] = v.map(item =>
        item && typeof item === "object" && !Array.isArray(item) ? snake2camel(item as Record<string, unknown>) : item
      );
    } else {
      out[camel] = v;
    }
  }
  return out;
}

export function mapStudent(raw: Record<string, unknown>): Student {
  const s = snake2camel(raw) as any;
  return {
    ...s,
    // DB columns can be NULL; components call string methods on these.
    rollNo: s.rollNo ?? "",
    name: s.name ?? "",
    section: s.section ?? "",
    fees: {
      applicationFee: s.applicationFee || 0,
      applicationFeeDiscount: s.applicationFeeDiscount || 0,
      admissionFee: s.admissionFee || 0,
      admissionFeeDiscount: s.admissionFeeDiscount || 0,
      tuitionFee: s.tuitionFee || 0,
      tuitionFeeDiscount: s.tuitionFeeDiscount || 0,
      vanFee: s.vanFee || 0,
      vanFeeDiscount: s.vanFeeDiscount || 0,
      hostelFee: s.hostelFee || 0,
      hostelFeeDiscount: s.hostelFeeDiscount || 0,
      hostelFromDate: s.hostelFromDate || "",
      hostelToDate: s.hostelToDate || "",
      sportsFee: s.sportsFee || 0,
      sportsFeeDiscount: s.sportsFeeDiscount || 0,
      examinationFee: s.examinationFee || 0,
      examinationFeeDiscount: s.examinationFeeDiscount || 0,
      uniformFee: s.uniformFee || 0,
      uniformFeeDiscount: s.uniformFeeDiscount || 0,
      culturalActivitiesFee: s.culturalActivitiesFee || 0,
      culturalActivitiesFeeDiscount: s.culturalActivitiesFeeDiscount || 0,
      annualDayFee: s.annualDayFee || 0,
      annualDayFeeDiscount: s.annualDayFeeDiscount || 0,
      booksFee: s.booksFee || 0,
      booksFeeDiscount: s.booksFeeDiscount || 0,
      developmentFee: s.developmentFee || 0,
      developmentFeeDiscount: s.developmentFeeDiscount || 0,
      previousYearPending: s.previousYearPending || 0,
      previousYearPendingDiscount: s.previousYearPendingDiscount || 0,
      otherFee: s.otherFee || 0,
      otherFeeDiscount: s.otherFeeDiscount || 0,
    },
    customFees: (s.customFees || []).map((cf: any) => ({ id: cf.id, name: cf.name, amount: cf.amount || 0, discount: cf.discount || 0 })),
    feesPaid: Number(s.feesPaid) || 0,
    feeEdits: s.feeEdits || [],
    documents: s.documents || { birthCertificate:false, oldTC:false, aadharCard:false, panCard:false, drudikarana:false },
    editHistory: s.editHistory || [],
    isRTO: !!(s.isRto || s.isRTO),
    isActive: s.isActive !== false && s.isActive !== 0,
    fatherHasLogin: !!s.fatherHasLogin,
    hasTransport: !!s.hasTransport,
    hasHostel: !!s.hasHostel,
    hasNavodaya: !!s.hasNavodaya,
  };
}

export function mapExamMark(raw: Record<string, unknown>): StudentExamMark {
  const m = snake2camel(raw) as any;
  const subs: SubjectMark[] = (m.subjectMarks || m.subjects || []).map((sm: any) => {
    const grade         = sm.grade ?? null;
    const isGradeSubj   = sm.isGradeSubject === true || grade !== null;
    // Use nullish coalescing — 0 is a valid maxMarks for grade subjects, don't coerce it to 100
    const maxMarks      = isGradeSubj ? 0 : (sm.maxMarks != null ? Number(sm.maxMarks) : (sm.max_marks != null ? Number(sm.max_marks) : 100));
    const obtainedMarks = isGradeSubj ? 0 : (sm.obtainedMarks != null ? Number(sm.obtainedMarks) : (sm.obtained_marks != null ? Number(sm.obtained_marks) : 0));
    // Oral/written split (null for total-only marks)
    const part = (v: unknown) => (v == null || isGradeSubj ? null : Number(v));
    return {
      subject: sm.subject || "", maxMarks, obtainedMarks, grade, isGradeSubject: isGradeSubj,
      absent: sm.absent === true || sm.absent === 1 || Number(sm.isAbsent ?? sm.is_absent ?? 0) === 1,
      absentOral: sm.absentOral === true || sm.absentOral === 1,
      absentWritten: sm.absentWritten === true || sm.absentWritten === 1,
      maxOral: part(sm.maxOral), maxWritten: part(sm.maxWritten), obtainedOral: part(sm.obtainedOral), obtainedWritten: part(sm.obtainedWritten),
    };
  });
  return { ...m, subjects: subs, subjectMarks: subs };
}

export function mapAttendanceRecord(raw: Record<string, unknown>): AttendanceRecord {
  const r = snake2camel(raw) as any;
  const entries: AttendanceEntry[] = Array.isArray(r.entries)
    ? r.entries.map((e: any) => ({ id: Number(e.id), studentId: Number(e.studentId ?? e.student_id), status: e.status as string }))
    : [];
  return {
    id:       Number(r.id),
    date:     String(r.date).split("T")[0],
    classId:  (r.classId ?? r.class_id) as string,
    section:  r.section as string,
    markedBy: (r.markedBy ?? r.marked_by ?? "") as string,
    markedAt: (r.markedAt ?? r.marked_at ?? "") as string,
    entries,
  };
}
