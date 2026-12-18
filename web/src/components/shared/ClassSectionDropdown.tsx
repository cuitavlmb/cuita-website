"use client";
import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import type { ClassItem } from "@/context/SuperAdminDataContext";

// Multi-select class+section picker (class teachers, event audiences). It stays open
// across clicks and toggles each pick on/off rather than closing after one choice.
export default function ClassSectionDropdown({ classList, selected, onSelect, placeholder, allOption, extraOption }: {
  classList: ClassItem[]; selected: { classId: string; section: string }[]; onSelect: (classId: string, section: string) => void; placeholder: string;
  /** Optional "All" choice at the top (e.g. an event for everyone). Shown as selected while nothing else is picked. */
  allOption?: { label?: string; onSelectAll: () => void };
  /** Optional choice shown under "All" (e.g. an event for Teachers/Staff only). While it is checked, "All" is not. */
  extraOption?: { label: string; checked: boolean; onSelect: () => void };
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);
  const labels = selected.map(s => `${classList.find(c => c.id === s.classId)?.name ?? s.classId} ${s.section}`);
  const allSelected = !!allOption && selected.length === 0 && !extraOption?.checked;
  const allLabel = allOption?.label ?? "All";
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-left flex items-center justify-between focus:outline-none focus:ring-2 focus:ring-blue-400">
        <span className={labels.length || allSelected || extraOption?.checked ? "text-gray-800 truncate" : "text-gray-400"}>{labels.length ? labels.join(", ") : extraOption?.checked ? extraOption.label : allSelected ? allLabel : placeholder}</span>
        <ChevronDown className={`w-4 h-4 text-gray-400 flex-shrink-0 ml-2 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg p-2 space-y-2">
          {allOption && (
            <label className="flex items-center gap-2 px-1 py-1 text-sm font-semibold text-gray-700 border-b border-gray-100 pb-2 cursor-pointer">
              <input type="checkbox" checked={allSelected} onChange={() => allOption.onSelectAll()} className="rounded border-gray-300 text-blue-600 focus:ring-blue-400" />
              {allLabel}
            </label>
          )}
          {extraOption && (
            <label className="flex items-center gap-2 px-1 py-1 text-sm font-semibold text-gray-700 border-b border-gray-100 pb-2 cursor-pointer">
              <input type="checkbox" checked={extraOption.checked} onChange={() => extraOption.onSelect()} className="rounded border-gray-300 text-blue-600 focus:ring-blue-400" />
              {extraOption.label}
            </label>
          )}
          {classList.map(cls => (
            <div key={cls.id}>
              <p className="text-xs font-bold text-gray-500 mb-1.5">{cls.name}</p>
              <div className="flex flex-wrap gap-1.5">
                {(cls.sections||[]).map(sec => {
                  const isSel = selected.some(s => s.classId === cls.id && s.section === sec);
                  return (
                    <button type="button" key={sec} onClick={() => onSelect(cls.id, sec)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-all ${isSel?"bg-amber-100 border-amber-400 text-amber-800":"bg-white border-gray-200 text-gray-500 hover:border-amber-300"}`}>
                      Sec {sec}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
