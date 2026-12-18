// Fee maths shared by the web parent/admin UI (via SuperAdminDataContext) and the
// mobile API, so both show identical totals. Kept free of "use client" so server
// routes can import it.

type FeeKey =
  | "applicationFee" | "admissionFee" | "tuitionFee" | "vanFee" | "hostelFee"
  | "sportsFee" | "examinationFee" | "uniformFee" | "culturalActivitiesFee" | "annualDayFee"
  | "booksFee" | "developmentFee" | "previousYearPending" | "otherFee";

export type FeeAmounts = Record<FeeKey | `${FeeKey}Discount`, number>;

export interface FeeInput {
  fees: FeeAmounts;
  customFees?: { name: string; amount: number; discount: number }[];
  isRTO?: boolean;
  hasHostel?: boolean;
}

export function calcStudentTotalFee(s: FeeInput): number {
  const f = s.fees;
  // RTE students: Tuition, Development and Prev. Year Pending are exempt (₹0).
  // Application, Van/Transport and Hostel fees still apply.
  const rte = s.isRTO || false;
  const standard = Math.max(0,
    (f.applicationFee - f.applicationFeeDiscount) +
    (f.admissionFee - f.admissionFeeDiscount) +
    (rte ? 0 : (f.tuitionFee - f.tuitionFeeDiscount)) +
    (f.vanFee - f.vanFeeDiscount) +
    (s.hasHostel ? (f.hostelFee - f.hostelFeeDiscount) : 0) +
    (f.sportsFee - f.sportsFeeDiscount) +
    (f.examinationFee - f.examinationFeeDiscount) +
    (f.uniformFee - f.uniformFeeDiscount) +
    (f.culturalActivitiesFee - f.culturalActivitiesFeeDiscount) +
    (f.annualDayFee - f.annualDayFeeDiscount) +
    (f.booksFee - f.booksFeeDiscount) +
    (rte ? 0 : (f.developmentFee - f.developmentFeeDiscount)) +
    (rte ? 0 : (f.previousYearPending - f.previousYearPendingDiscount)) +
    ((f.otherFee||0) - (f.otherFeeDiscount||0))
  );
  const custom = (s.customFees || []).reduce((sum, cf) => sum + Math.max(0, cf.amount - cf.discount), 0);
  return standard + custom;
}

// Display order + labels of the Fee Breakdown table on the parent Fee Details page.
export const FEE_BREAKDOWN_ROWS: { label: string; key: FeeKey; column: string }[] = [
  { label: "Application Fee",       key: "applicationFee",        column: "application_fee" },
  { label: "Admission Fee",         key: "admissionFee",          column: "admission_fee" },
  { label: "Tuition Fee",           key: "tuitionFee",            column: "tuition_fee" },
  { label: "Sports Fee",            key: "sportsFee",             column: "sports_fee" },
  { label: "Examination Fee",       key: "examinationFee",        column: "examination_fee" },
  { label: "Uniform Fee",           key: "uniformFee",            column: "uniform_fee" },
  { label: "Cultural Activities",   key: "culturalActivitiesFee", column: "cultural_activities_fee" },
  { label: "Annual Day",            key: "annualDayFee",          column: "annual_day_fee" },
  { label: "Books Fee",             key: "booksFee",              column: "books_fee" },
  { label: "Van Fee",               key: "vanFee",                column: "van_fee" },
  { label: "Hostel Fee",            key: "hostelFee",             column: "hostel_fee" },
  { label: "Development Fee",       key: "developmentFee",        column: "development_fee" },
  { label: "Previous Year Pending", key: "previousYearPending",   column: "previous_year_pending" },
  { label: "Other Fee",             key: "otherFee",              column: "other_fee" },
];

// Builds a FeeInput straight from a raw snake_case students row (as returned by
// getParentChildren) — the server-side equivalent of mapStudent's fee fields.
export function feeInputFromRow(row: Record<string, any>): FeeInput {
  const fees = {} as FeeAmounts;
  for (const { key, column } of FEE_BREAKDOWN_ROWS) {
    fees[key] = Number(row[column]) || 0;
    fees[`${key}Discount`] = Number(row[`${column}_discount`]) || 0;
  }
  return {
    fees,
    customFees: (row.custom_fees || []).map((cf: any) => ({ name: cf.name, amount: Number(cf.amount) || 0, discount: Number(cf.discount) || 0 })),
    isRTO: !!row.is_rto,
    hasHostel: !!row.has_hostel,
  };
}
