import { academicYearLabel } from "../../src/config/school.config";
import { describe, it, expect } from "vitest";
import { calcStudentTotalFee, feeInputFromRow, FEE_BREAKDOWN_ROWS, type FeeInput } from "@/lib/feeCalc";
import { numberToWordsIndian, nextReceiptNumber, formatStudentAddress, twoDigitsToWords, threeDigitsToWords } from "@/lib/feeReceiptPdf";
import { formatDob } from "@/lib/drudikaranaPdf";

const KEYS = FEE_BREAKDOWN_ROWS.map(r => r.key);
function fees(over: Record<string, number> = {}, extra: Partial<FeeInput> = {}): FeeInput {
  const f: any = {};
  for (const k of KEYS) { f[k] = 0; f[`${k}Discount`] = 0; }
  return { fees: { ...f, ...over }, ...extra };
}

describe("UT-FEE student fee total", () => {
  it("UT-FEE-1 all zero -> 0", () => expect(calcStudentTotalFee(fees())).toBe(0));

  it("UT-FEE-2 sums every fee and subtracts each discount", () => {
    const s = fees({ tuitionFee: 10000, tuitionFeeDiscount: 1000, booksFee: 500, sportsFee: 200, sportsFeeDiscount: 50 });
    expect(calcStudentTotalFee(s)).toBe(9000 + 500 + 150);
  });

  it("UT-FEE-3 RTE student: tuition, development and previous-year pending are exempt; van still applies", () => {
    const s = fees({ tuitionFee: 10000, developmentFee: 500, previousYearPending: 200, vanFee: 300, booksFee: 100 }, { isRTO: true });
    expect(calcStudentTotalFee(s)).toBe(300 + 100);
  });

  it("UT-FEE-4 hostel fee counts only for hostel students", () => {
    expect(calcStudentTotalFee(fees({ hostelFee: 5000 }))).toBe(0);
    expect(calcStudentTotalFee(fees({ hostelFee: 5000, hostelFeeDiscount: 500 }, { hasHostel: true }))).toBe(4500);
  });

  it("UT-FEE-5 a total can never go below zero (discount larger than all fees)", () => {
    expect(calcStudentTotalFee(fees({ tuitionFee: 100, tuitionFeeDiscount: 500, admissionFee: 300 }))).toBe(0);
  });

  it("UT-FEE-6 custom fees add (amount - discount), each clamped at zero", () => {
    const s = fees({ tuitionFee: 1000 }, { customFees: [{ name: "Trip", amount: 100, discount: 30 }, { name: "Bad", amount: 50, discount: 80 }] });
    expect(calcStudentTotalFee(s)).toBe(1000 + 70 + 0);
  });

  it("UT-FEE-7 otherFee undefined is treated as 0", () => {
    const s = fees({ tuitionFee: 100 });
    delete (s.fees as any).otherFee; delete (s.fees as any).otherFeeDiscount;
    expect(calcStudentTotalFee(s)).toBe(100);
  });

  it("UT-FEE-8 feeInputFromRow maps snake_case columns, discounts, custom fees and flags", () => {
    const input = feeInputFromRow({
      tuition_fee: "12000", tuition_fee_discount: 2000, van_fee: 600, is_rto: 1, has_hostel: 0,
      custom_fees: [{ name: "Lab", amount: "250", discount: null }],
    });
    expect(input.fees.tuitionFee).toBe(12000);
    expect(input.fees.tuitionFeeDiscount).toBe(2000);
    expect(input.fees.vanFee).toBe(600);
    expect(input.fees.booksFee).toBe(0);
    expect(input.isRTO).toBe(true);
    expect(input.hasHostel).toBe(false);
    expect(input.customFees).toEqual([{ name: "Lab", amount: 250, discount: 0 }]);
    expect(calcStudentTotalFee(input)).toBe(600 + 250);   // RTE: tuition exempt
  });

  it("UT-FEE-9 feeInputFromRow tolerates an empty row", () => {
    const input = feeInputFromRow({});
    expect(calcStudentTotalFee(input)).toBe(0);
    expect(input.customFees).toEqual([]);
  });
});

describe("UT-RCP amount in words (Indian numbering)", () => {
  it.each([
    [0, "Zero Rupees Only"],
    [1, "One Rupee Only"],
    [2, "Two Rupees Only"],
    [19, "Nineteen Rupees Only"],
    [21, "Twenty One Rupees Only"],
    [100, "One Hundred Rupees Only"],
    [101, "One Hundred One Rupees Only"],
    [1000, "One Thousand Rupees Only"],
    [12345, "Twelve Thousand Three Hundred Forty Five Rupees Only"],
    [100000, "One Lakh Rupees Only"],
    [1234567, "Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Rupees Only"],
    [10000000, "One Crore Rupees Only"],
    [12.6, "Thirteen Rupees Only"],
    [-5, "Five Rupees Only"],
  ])("UT-RCP-1 numberToWordsIndian(%s)", (n, words) => expect(numberToWordsIndian(n)).toBe(words));

  it("UT-RCP-2 NaN and undefined fall back to zero", () => {
    expect(numberToWordsIndian(NaN)).toBe("Zero Rupees Only");
    expect(numberToWordsIndian(undefined as any)).toBe("Zero Rupees Only");
  });

  it("UT-RCP-3 helper functions", () => {
    expect(twoDigitsToWords(0)).toBe("");
    expect(twoDigitsToWords(40)).toBe("Forty");
    expect(threeDigitsToWords(305)).toBe("Three Hundred Five");
  });

  it("UT-RCP-4 nextReceiptNumber starts at 1001 and increments past the highest RCP number", () => {
    expect(nextReceiptNumber([])).toBe(`RCP/1001/${academicYearLabel()}`);
    expect(nextReceiptNumber([], "2026-27")).toBe("RCP/1001/2026-27");
    expect(nextReceiptNumber([{ receiptNo: "RCP/1001/2025-26" }, { receiptNo: "RCP/1007/2025-26" }, { receiptNo: "REC-123456" }])).toBe(`RCP/1008/${academicYearLabel()}`);
  });

  it("UT-RCP-5 formatStudentAddress joins village, taluk, city and pincode", () => {
    expect(formatStudentAddress({ village: "V", taluk: "T", city: "C", pincode: "000000" })).toBe("V, T, C - 000000");
    expect(formatStudentAddress({ village: "V" })).toBe("V");
    expect(formatStudentAddress({ pincode: "000000" })).toBe("000000");
    expect(formatStudentAddress({})).toBe("");
  });
});

describe("UT-DOB date of birth in words", () => {
  it("UT-DOB-1 valid date", () => {
    expect(formatDob("2019-10-28")).toEqual({ display: "28-10-2019", words: "Twenty Eight October Two Thousand Nineteen" });
  });
  it("UT-DOB-2 ISO timestamp and single-digit parts", () => {
    expect(formatDob("2020-3-5T00:00:00.000Z").display).toBe("05-03-2020");
  });
  it("UT-DOB-3 invalid or empty input is passed through with no words", () => {
    expect(formatDob("")).toEqual({ display: "", words: "" });
    expect(formatDob(undefined)).toEqual({ display: "", words: "" });
    expect(formatDob("not a date")).toEqual({ display: "not a date", words: "" });
    expect(formatDob("2020-13-01").words).toBe("");
    expect(formatDob("2020-01-32").words).toBe("");
  });
});
