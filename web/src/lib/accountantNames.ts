// The Accountant drop-downs of Reports and Finance list the people who really are accountants (Staffs with the role Accountant) and
// the person who is logged in. Names that only appear on old records (a typed name, "Super Admin" before the name was saved, a
// removed staff member) are grouped under one "Others" choice, so the totals still add up.

export const OTHERS_VALUE = "__others__";
export const OTHERS_LABEL = "Others (not in the staff list)";

export interface StaffLike { name: string; role?: string }

/** Names are compared trimmed with inner spaces collapsed: "TO BE UPDATED " on a receipt is the staff member "TO BE UPDATED". */
export const normName = (n: string | undefined | null): string => (n ?? "").trim().replace(/\s+/g, " ");

/** Names that count as real accountants: Staffs with the role Accountant, plus the logged-in user. */
export function realAccountants(staffs: StaffLike[], currentUserName?: string): Set<string> {
  const set = new Set<string>();
  for (const s of staffs) if ((s.role ?? "").trim().toLowerCase() === "accountant" && normName(s.name)) set.add(normName(s.name));
  if (normName(currentUserName)) set.add(normName(currentUserName));
  return set;
}

/** The drop-down choices: All, each real accountant, and Others when some records carry another name. */
export function accountantOptions(recordedNames: Array<string | undefined | null>, real: Set<string>): { value: string; label: string }[] {
  const opts = [{ value: "All", label: "All Accountants" }];
  for (const n of [...real].sort((a, b) => a.localeCompare(b))) opts.push({ value: n, label: n });
  if (recordedNames.some(n => !!normName(n) && !real.has(normName(n)))) opts.push({ value: OTHERS_VALUE, label: OTHERS_LABEL });
  return opts;
}

/** Does a record's collector/adder name belong to the chosen filter? */
export function matchesAccountant(name: string | undefined | null, filter: string, real: Set<string>): boolean {
  if (filter === "All") return true;
  const n = normName(name);
  if (filter === OTHERS_VALUE) return !!n && !real.has(n);
  return n === normName(filter);
}

/** The row name of an accountant-wise report: real names stay, everything else is one "Others" row. */
export function accountantGroup(name: string | undefined | null, real: Set<string>): string {
  const n = normName(name);
  return n && real.has(n) ? n : OTHERS_LABEL;
}
