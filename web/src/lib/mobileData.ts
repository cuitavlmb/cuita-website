import { NextResponse } from "next/server";

// Response shaping for /api/mobile/* — only the fields the parent app shows, so
// the phone never receives guardian Aadhaar, fee-edit logs, etc.

export function getClassDisplay(classId: string) {
  if (classId === "BBS" || classId === "LKG" || classId === "UKG") return classId;
  return `Class ${classId}`;
}

export function childSummary(row: any) {
  return {
    id: Number(row.id),
    studentId: row.student_id ?? null,
    name: row.name ?? "",
    class: String(row.class ?? ""),
    classDisplay: getClassDisplay(String(row.class ?? "")),
    section: row.section ?? "",
    rollNo: row.roll_no ?? "",
    satsNumber: row.sats_number ?? "",
    admissionNumber: row.admission_number ?? "",
    school: row.school ?? "",
    dob: row.dob ?? "",
    gender: row.gender ?? "",
    hasHostel: !!row.has_hostel,
    hasTransport: !!row.has_transport,
    transportRouteId: row.transport_route_id ?? null,
    dropPoint: row.drop_point ?? "",
    classTeacherName: row.class_teacher_name ?? null,
  };
}

export function serverError(e: any) {
  return NextResponse.json({ error: e?.message || "Something went wrong" }, { status: 500 });
}

export function parseAreas(raw: unknown): { name: string; distanceKm: number }[] {
  try {
    const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(arr) ? arr.map((a: any) => ({ name: String(a.name ?? ""), distanceKm: Number(a.distanceKm ?? a.distance_km ?? 0) })) : [];
  } catch {
    return [];
  }
}
