"use client";
import { Bus, MapPin, AlertCircle } from "lucide-react";
import { useSchoolData, Student } from "@/context/SuperAdminDataContext";

function fmt(n: number) {
  return `₹${n.toLocaleString("en-IN")}`;
}

export function ParentTransportDetails() {
  const { students, routes, loading } = useSchoolData();

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading transport details…</div>;
  }

  const student: Student | undefined = students[0];
  if (!student) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Student record not found.</div>;
  }

  if (!student.hasTransport) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-10 flex flex-col items-center text-center">
        <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-3">
          <Bus className="w-7 h-7 text-gray-300" />
        </div>
        <p className="font-black text-gray-700">No School Transport</p>
        <p className="text-sm text-gray-400 mt-1">{student.name} does not use school transport.</p>
      </div>
    );
  }

  const route = routes.find(r => r.id === student.transportRouteId) ?? null;

  if (!route) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-center gap-3">
        <AlertCircle className="w-6 h-6 text-amber-600 flex-shrink-0" />
        <div>
          <p className="font-semibold text-amber-800">Transport Not Yet Assigned</p>
          <p className="text-sm text-amber-600">Transport is enabled for {student.name}, but no route has been assigned yet — please contact the school office.</p>
        </div>
      </div>
    );
  }

  const vanFee = student.fees.vanFee;
  const vanFeeDiscount = student.fees.vanFeeDiscount;
  const netVanFee = vanFee - vanFeeDiscount;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
          <Bus className="w-5 h-5 text-blue-600" />
          <h3 className="font-black text-gray-800">Van & Route Details</h3>
        </div>
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div><p className="text-xs text-gray-500 mb-1">Route Name</p><p className="font-semibold text-gray-800">{route.routeName}</p></div>
            <div><p className="text-xs text-gray-500 mb-1">Route No.</p><p className="font-semibold text-gray-800">{route.routeNo}</p></div>
            <div><p className="text-xs text-gray-500 mb-1">Bus / Van No.</p><p className="font-semibold text-blue-700">{route.busNumber || "—"}</p></div>
            <div><p className="text-xs text-gray-500 mb-1">Driver</p><p className="font-semibold text-gray-800">{route.driverName || "Not assigned"}</p></div>
            <div><p className="text-xs text-gray-500 mb-1">Driver Phone</p><p className="font-semibold text-gray-800">{route.driverPhone || "—"}</p></div>
          </div>

          {route.areas && route.areas.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 mb-2">Route Coverage</p>
              <div className="flex flex-wrap gap-1.5">
                {route.areas.map((area, i) => (
                  <span key={i} className={`px-2.5 py-1 text-xs rounded-full ${area.name === student.dropPoint ? "bg-blue-600 text-white font-semibold" : "bg-blue-50 text-blue-700"}`}>
                    {area.name} ({area.distanceKm} km)
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-gray-100 pt-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
              <MapPin className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Drop Point</p>
              <p className="font-black text-gray-800">{student.dropPoint || <span className="text-gray-400 italic font-normal">Not set</span>}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h3 className="font-black text-gray-800">Van Fee</h3>
        </div>
        <div className="p-6">
          <table className="w-full">
            <tbody>
              <tr>
                <td className="py-2 text-sm text-gray-700">Amount</td>
                <td className="py-2 text-sm text-right text-gray-600">{fmt(vanFee)}</td>
              </tr>
              {vanFeeDiscount > 0 && (
                <tr>
                  <td className="py-2 text-sm text-gray-700">Discount</td>
                  <td className="py-2 text-sm text-right text-emerald-600">-{fmt(vanFeeDiscount)}</td>
                </tr>
              )}
              <tr className="border-t border-gray-100">
                <td className="py-2 text-sm font-black text-gray-800">Net Van Fee</td>
                <td className="py-2 text-sm text-right font-black text-gray-900">{fmt(netVanFee)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
