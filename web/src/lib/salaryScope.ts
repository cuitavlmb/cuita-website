import { NextRequest } from "next/server";
import { getSession } from "./auth";

// Only the super admin may see or change what a person is paid. Accountants see everything else.
export async function canSeeSalary(req: NextRequest): Promise<boolean> {
  return (await getSession(req))?.role === "superadmin";
}

// Remove the pay figure from rows sent to anyone else.
export function withoutSalary<T extends Record<string, any>>(rows: T[]): T[] {
  return rows.map(r => { const { salary, ...rest } = r; void salary; return rest as T; });
}

// Student identity numbers and caste are for the office only — a teacher never receives them.
export const STUDENT_ID_FIELDS = ["aadhaar", "father_aadhaar", "sats_number", "pen_number", "caste"] as const;
export function withoutStudentIds<T extends Record<string, any>>(rows: T[]): T[] {
  return rows.map(r => {
    const rest: Record<string, any> = { ...r };
    for (const k of STUDENT_ID_FIELDS) delete rest[k];
    return rest as T;
  });
}
