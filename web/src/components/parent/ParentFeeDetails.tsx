"use client";
import { FileText, CheckCircle, AlertCircle } from "lucide-react";
import { useSchoolData, calcStudentTotalFee, Student } from "@/context/SuperAdminDataContext";

function fmt(n: number) {
  return `₹${n.toLocaleString("en-IN")}`;
}

export function ParentFeeDetails() {
  const { students, loading } = useSchoolData();

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading fee details…</div>;
  }

  const student: Student | undefined = students[0];
  if (!student) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Student record not found.</div>;
  }

  const totalFee = calcStudentTotalFee(student);
  const paid = student.feesPaid;
  const due = totalFee - paid;
  const prevYearPending = student.fees.previousYearPending - student.fees.previousYearPendingDiscount;

  const feeBreakdown = [
    { label: "Application Fee", amount: student.fees.applicationFee, discount: student.fees.applicationFeeDiscount },
    { label: "Admission Fee", amount: student.fees.admissionFee, discount: student.fees.admissionFeeDiscount },
    { label: "Tuition Fee", amount: student.fees.tuitionFee, discount: student.fees.tuitionFeeDiscount },
    { label: "Sports Fee", amount: student.fees.sportsFee, discount: student.fees.sportsFeeDiscount },
    { label: "Examination Fee", amount: student.fees.examinationFee, discount: student.fees.examinationFeeDiscount },
    { label: "Uniform Fee", amount: student.fees.uniformFee, discount: student.fees.uniformFeeDiscount },
    { label: "Cultural Activities", amount: student.fees.culturalActivitiesFee, discount: student.fees.culturalActivitiesFeeDiscount },
    { label: "Annual Day", amount: student.fees.annualDayFee, discount: student.fees.annualDayFeeDiscount },
    { label: "Books Fee", amount: student.fees.booksFee, discount: student.fees.booksFeeDiscount },
    { label: "Van Fee", amount: student.fees.vanFee, discount: student.fees.vanFeeDiscount },
    // Hostel Fee only applies to boarders — the amount can be non-zero even for
    // non-boarders (a leftover class default), so gate on hasHostel explicitly
    // rather than relying on the amount>0 filter below.
    ...(student.hasHostel ? [{ label: "Hostel Fee", amount: student.fees.hostelFee, discount: student.fees.hostelFeeDiscount }] : []),
    { label: "Development Fee", amount: student.fees.developmentFee, discount: student.fees.developmentFeeDiscount },
    { label: "Previous Year Pending", amount: student.fees.previousYearPending, discount: student.fees.previousYearPendingDiscount },
    { label: "Other Fee", amount: student.fees.otherFee, discount: student.fees.otherFeeDiscount },
    ...(student.customFees || []).map(cf => ({ label: cf.name, amount: cf.amount, discount: cf.discount })),
  ].filter(f => f.amount > 0);

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-lg bg-blue-100 flex items-center justify-center">
              <FileText className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Total Fee</p>
              <p className="text-2xl font-black text-gray-800">{fmt(totalFee)}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-lg bg-emerald-100 flex items-center justify-center">
              <CheckCircle className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Paid</p>
              <p className="text-2xl font-black text-emerald-600">{fmt(paid)}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-lg bg-rose-100 flex items-center justify-center">
              <AlertCircle className="w-6 h-6 text-rose-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Due</p>
              <p className="text-2xl font-black text-rose-600">{due > 0 ? fmt(due) : "Paid ✓"}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Fee Breakdown */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h3 className="font-black text-gray-800">Fee Breakdown</h3>
        </div>
        <div className="p-6 overflow-x-auto">
          <table className="w-full min-w-[480px]">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left text-xs font-semibold text-gray-500 pb-3 whitespace-nowrap">Fee Type</th>
                <th className="text-right text-xs font-semibold text-gray-500 pb-3 whitespace-nowrap">Amount</th>
                <th className="text-right text-xs font-semibold text-gray-500 pb-3 whitespace-nowrap">Discount</th>
                <th className="text-right text-xs font-semibold text-gray-500 pb-3 whitespace-nowrap">Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {feeBreakdown.map((fee, i) => (
                <tr key={i}>
                  <td className="py-3 text-sm text-gray-700">{fee.label}</td>
                  <td className="py-3 text-sm text-right text-gray-600">{fmt(fee.amount)}</td>
                  <td className="py-3 text-sm text-right text-emerald-600">{fee.discount > 0 ? `-${fmt(fee.discount)}` : "—"}</td>
                  <td className="py-3 text-sm text-right font-semibold text-gray-800">{fmt(fee.amount - fee.discount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-gray-200">
              <tr>
                <td className="py-3 text-sm font-black text-gray-800">TOTAL</td>
                <td className="py-3 text-sm text-right"></td>
                <td className="py-3 text-sm text-right"></td>
                <td className="py-3 text-sm text-right font-black text-gray-900">{fmt(totalFee)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {prevYearPending > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-orange-600" />
            <div>
              <p className="font-semibold text-orange-800">Previous Year Pending: {fmt(prevYearPending)}</p>
              <p className="text-sm text-orange-600">This amount is included in the total due</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
