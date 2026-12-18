"use client";
import { useMemo } from "react";
import { useSchoolData, Village } from "@/context/SuperAdminDataContext";

export type DropPointChoice = { dropVillageId: number | null; dropPoint: string; transportRouteId: number | null; distanceKm: number };

/** Finds the student's village by id, or by its name for students saved before villages had ids. */
export function findVillage(villages: Village[], dropVillageId?: number | null, dropPoint?: string): Village | undefined {
  return (dropVillageId ? villages.find(v => v.id === dropVillageId) : undefined)
    ?? (dropPoint ? villages.find(v => v.name === dropPoint) : undefined);
}

/**
 * Drop point first: lists every village. The chosen village decides the route, bus and driver,
 * which are shown read-only underneath (a village belongs to one route).
 */
export default function DropPointPicker({ dropVillageId, dropPoint, onChange, compact = false }: {
  dropVillageId?: number | null; dropPoint?: string; onChange: (c: DropPointChoice) => void; compact?: boolean;
}) {
  const { villages, routes } = useSchoolData();
  const sorted = useMemo(() => [...villages].sort((a, b) => a.name.localeCompare(b.name)), [villages]);
  const selected = findVillage(villages, dropVillageId, dropPoint);
  const routeOf = (v?: Village) => (v ? routes.find(r => r.id === v.routeIds[0]) : undefined);
  const route = routeOf(selected);

  const pick = (idStr: string) => {
    const v = villages.find(x => x.id === Number(idStr));
    onChange(v
      ? { dropVillageId: v.id, dropPoint: v.name, transportRouteId: v.routeIds[0] ?? null, distanceKm: v.distanceKm }
      : { dropVillageId: null, dropPoint: "", transportRouteId: null, distanceKm: 0 });
  };

  const input = compact
    ? "w-full px-2 py-1.5 text-sm border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-400"
    : "w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500";
  const label = compact ? "text-xs text-gray-500 mb-1 block" : "block text-sm font-medium text-gray-700 mb-1";

  return (
    <div className="space-y-2">
      <div>
        <label className={label}>Drop Point / Village *</label>
        <select value={selected?.id ?? ""} onChange={e => pick(e.target.value)} className={input}>
          <option value="">Select drop point</option>
          {sorted.map(v => {
            const r = routeOf(v);
            return (
              <option key={v.id} value={v.id} disabled={!r}>
                {v.name} ({v.distanceKm} km) — {r ? `${r.routeName} (${r.routeNo})` : "not on any route"}
              </option>
            );
          })}
        </select>
      </div>
      <div className={`grid ${compact ? "grid-cols-2" : "grid-cols-3"} gap-2 text-xs bg-gray-50 border border-gray-200 rounded-lg p-2`}>
        <div><span className="text-gray-500">Route (set by drop point)</span><p className="font-semibold text-gray-800">{route ? `${route.routeName} (${route.routeNo})` : "—"}</p></div>
        <div><span className="text-gray-500">Bus / Van No.</span><p className="font-semibold text-blue-700">{route?.busNumber || "—"}</p></div>
        <div><span className="text-gray-500">Driver</span><p className="font-semibold text-gray-800">{route ? `${route.driverName || "—"}${route.driverPhone ? ` · ${route.driverPhone}` : ""}` : "—"}</p></div>
      </div>
    </div>
  );
}
