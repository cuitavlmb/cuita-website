import { describe, it, expect } from "vitest";
import { withoutStudentIds, STUDENT_ID_FIELDS } from "@/lib/salaryScope";

describe("UNIT-TCH-HIDE office-only student fields", () => {
  it("removes Aadhaar, father's Aadhaar, SATS, PEN and caste and keeps everything else", () => {
    const [row] = withoutStudentIds([{ id: 1, name: "A", class: "1", aadhaar: "1", father_aadhaar: "2", sats_number: "3", pen_number: "4", caste: "5", fees_paid: 10 }]);
    for (const k of STUDENT_ID_FIELDS) expect(k in row).toBe(false);
    expect(row).toEqual({ id: 1, name: "A", class: "1", fees_paid: 10 });
  });
});
