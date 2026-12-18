import { describe, it, expect } from "vitest";
import { decide } from "../../src/lib/policy";

const allowed = (r: string) => r === "allow";

describe("UNIT-ACP accountant limits (policy table)", () => {
  it("UNIT-ACP-1 an accountant cannot add or delete teachers or staff, but can edit them", () => {
    for (const [m, p] of [["POST", "super-admin/teachers"], ["DELETE", "super-admin/teachers/5"], ["POST", "super-admin/staff"], ["DELETE", "super-admin/staff/5"]] as const) {
      expect(allowed(decide("accountant", m, p)), `${m} ${p}`).toBeFalsy();
      expect(allowed(decide("superadmin", m, p)), `super ${m} ${p}`).toBeTruthy();
    }
    expect(allowed(decide("accountant", "PUT", "super-admin/teachers/5"))).toBeTruthy();
    expect(allowed(decide("accountant", "PUT", "super-admin/staff/5"))).toBeTruthy();
  });
  it("UNIT-ACP-2 an accountant can read but not change the fee structure", () => {
    expect(allowed(decide("accountant", "GET", "super-admin/fee-structure"))).toBeTruthy();
    expect(allowed(decide("accountant", "POST", "super-admin/fee-structure"))).toBeFalsy();
    expect(allowed(decide("accountant", "PUT", "super-admin/fee-structure/3"))).toBeFalsy();
    expect(allowed(decide("superadmin", "POST", "super-admin/fee-structure"))).toBeTruthy();
  });
});
