import { NextRequest, NextResponse } from "next/server";
import { requireChild } from "@/lib/mobileAuth";
import { calcStudentTotalFee, feeInputFromRow, FEE_BREAKDOWN_ROWS } from "@/lib/feeCalc";
import { serverError } from "@/lib/mobileData";

// Same numbers as the web parent "Fee Details" page.
export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const { studentId } = await params;
    const auth = await requireChild(req, studentId);
    if (!auth.ok) return auth.response;
    const { child } = auth.value;

    const input = feeInputFromRow(child);
    const total = calcStudentTotalFee(input);
    const paid = Number(child.fees_paid) || 0;
    // Hostel Fee only applies to boarders — its stored amount can be non-zero even
    // for non-boarders (a leftover class default), so gate on hasHostel explicitly
    // rather than relying on the amount>0 filter below.
    const breakdown = [
      ...FEE_BREAKDOWN_ROWS.filter(({ key }) => key !== "hostelFee" || input.hasHostel)
        .map(({ label, key }) => ({ label, amount: input.fees[key], discount: input.fees[`${key}Discount`] })),
      ...(input.customFees || []).map((cf) => ({ label: cf.name, amount: cf.amount, discount: cf.discount })),
    ]
      .filter((f) => f.amount > 0)
      .map((f) => ({ ...f, net: f.amount - f.discount }));

    return NextResponse.json({
      total,
      paid,
      due: total - paid,
      previousYearPending: input.fees.previousYearPending - input.fees.previousYearPendingDiscount,
      breakdown,
    });
  } catch (e: any) {
    return serverError(e);
  }
}
