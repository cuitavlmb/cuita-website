import { describe, it, expect } from "vitest";
import { realAccountants, accountantOptions, matchesAccountant, accountantGroup, OTHERS_VALUE, OTHERS_LABEL } from "@/lib/accountantNames";

const staffs = [
  { name: "Ravi Kumar", role: "Accountant" },
  { name: "Mohan", role: "Driver" },
  { name: "Latha", role: "accountant " },
];

describe("UNIT-ACC accountant lists", () => {
  it("UNIT-ACC-1 real accountants are the Accountant staff plus the logged-in user, nobody else", () => {
    const real = realAccountants(staffs, "Super Admin Name");
    expect([...real].sort()).toEqual(["Latha", "Ravi Kumar", "Super Admin Name"]);
    expect(real.has("Mohan")).toBe(false);
  });

  it("UNIT-ACC-2 the options list the real accountants and add Others only when a record carries another name", () => {
    const real = realAccountants(staffs, "Boss");
    const none = accountantOptions(["Ravi Kumar", "Boss"], real);
    expect(none.map(o => o.value)).toEqual(["All", "Boss", "Latha", "Ravi Kumar"]);
    const some = accountantOptions(["Ravi Kumar", "Someone typed"], real);
    expect(some.at(-1)).toEqual({ value: OTHERS_VALUE, label: OTHERS_LABEL });
  });

  it("UNIT-ACC-3 the filter matches one name, everything, or exactly the names that are not real", () => {
    const real = realAccountants(staffs, "Boss");
    expect(matchesAccountant("Anyone", "All", real)).toBe(true);
    expect(matchesAccountant("Ravi Kumar", "Ravi Kumar", real)).toBe(true);
    expect(matchesAccountant("Latha", "Ravi Kumar", real)).toBe(false);
    expect(matchesAccountant("Someone typed", OTHERS_VALUE, real)).toBe(true);
    expect(matchesAccountant("Ravi Kumar", OTHERS_VALUE, real)).toBe(false);
  });

  it("UNIT-ACC-4 the totals add up: real names stay, all other names fall into one Others row", () => {
    const real = realAccountants(staffs, "Boss");
    const rows = [{ n: "Ravi Kumar", a: 100 }, { n: "Typed A", a: 50 }, { n: "Typed B", a: 25 }, { n: "Boss", a: 10 }];
    const byGroup = new Map<string, number>();
    for (const r of rows) byGroup.set(accountantGroup(r.n, real), (byGroup.get(accountantGroup(r.n, real)) ?? 0) + r.a);
    expect(byGroup.get(OTHERS_LABEL)).toBe(75);
    expect([...byGroup.values()].reduce((s, v) => s + v, 0)).toBe(185);
  });
});

import { cleanFatherAadhaar } from "../../src/lib/studentExtraFields";
describe("UNIT-FAD father's Aadhaar (optional)", () => {
  it("UNIT-FAD-1 empty is allowed, 12 digits are stored as XXXX-XXXX-XXXX, anything else is invalid", () => {
    expect(cleanFatherAadhaar("")).toBeNull();
    expect(cleanFatherAadhaar(undefined)).toBeNull();
    expect(cleanFatherAadhaar("1234 5678 9012")).toBe("1234-5678-9012");
    expect(cleanFatherAadhaar("123456789012")).toBe("1234-5678-9012");
    expect(cleanFatherAadhaar("12345")).toBeUndefined();
  });
});

describe("UNIT-ACC names with stray spaces", () => {
  it("UNIT-ACC-5 an accountant saved as 'A B ' is matched by receipts with or without the space, never Others", () => {
    const real = realAccountants([{ name: "RAVI KUMAR K ", role: "Accountant" }], "Boss");
    expect(accountantGroup("RAVI KUMAR K ", real)).toBe("RAVI KUMAR K");
    expect(accountantGroup("RAVI  KUMAR K", real)).toBe("RAVI KUMAR K");
    expect(matchesAccountant("RAVI KUMAR K ", "RAVI KUMAR K", real)).toBe(true);
    expect(matchesAccountant("RAVI KUMAR K ", OTHERS_VALUE, real)).toBe(false);
    expect(accountantOptions(["RAVI KUMAR K "], real).some(o => o.value === OTHERS_VALUE)).toBe(false);
  });
});
