"use client";
import { useState, useEffect, startTransition } from "react";
import { SCHOOL } from "@/config/school.config";
import { useRouter } from "next/navigation";
import { Users, ArrowRight, LogOut } from "lucide-react";
import Image from "next/image";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import PersonAvatar from "@/components/shared/PersonAvatar";

interface ChildOption {
  id: number; name: string; class: string; section: string;
  rollNo?: string; roll_no?: string; school: string;
  admissionNumber?: string; admission_number?: string;
  studentId?: string; student_id?: string; gender?: string;
}

export default function ParentStudentSelect() {
  const router = useRouter();
  const { content } = useWebsiteContent();
  const logoSrc = content.assets.logo || "/images/school-logo.png";
  const [parentInfo, setParentInfo] = useState<{ name: string; phone: string } | null>(null);
  const [children, setChildren] = useState<ChildOption[]>([]);
  const [classNames, setClassNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const getClassDisplay = (classId: string) => classNames[classId] ?? classId;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const pending = localStorage.getItem("parentLoginPending");
    const existing = localStorage.getItem("parentUser");
    let info: { name: string; phone: string } | null = null;
    if (pending) { try { info = JSON.parse(pending); } catch {} }
    else if (existing) { try { const u = JSON.parse(existing); info = { name: u.name, phone: u.phone }; } catch {} }
    if (!info?.phone) { startTransition(() => router.replace("/parent-login")); return; }
    setParentInfo(info);

    fetch(`/api/parent/students?phone=${encodeURIComponent(info.phone)}`)
      .then(res => res.json())
      .then(data => {
        const list = data.students || [];
        if (list.length === 0) { setError("No children found for this account."); }
        setChildren(list);
        setLoading(false);
      })
      .catch(() => { setError("Could not load your children's records."); setLoading(false); });

    fetch("/api/super-admin/classes")
      .then(res => res.json())
      .then(data => {
        const map: Record<string, string> = {};
        for (const c of data.classes || []) map[c.id] = c.name;
        setClassNames(map);
      })
      .catch(() => {});
  }, [router]);

  const selectChild = (c: ChildOption) => {
    if (!parentInfo) return;
    localStorage.setItem("parentUser", JSON.stringify({
      name: parentInfo.name, phone: parentInfo.phone,
      childId: c.id, childName: c.name, childClass: c.class, childSection: c.section,
      siblingCount: children.length,
    }));
    localStorage.removeItem("parentLoginPending");
    startTransition(() => router.push("/parent"));
  };

  const handleLogout = () => {
    localStorage.removeItem("parentUser");
    localStorage.removeItem("parentLoginPending");
    startTransition(() => router.push("/parent-login"));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#070e1c] via-[#0f1e3d] to-[#0a1628] flex items-center justify-center">
        <p className="text-white/70 text-sm">Loading your children…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#070e1c] via-[#0f1e3d] to-[#0a1628] flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-4 bg-white/50 backdrop-blur-sm border-b border-teal-100/20">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white shadow-md flex items-center justify-center">
            <Image src={logoSrc} alt="Logo" width={36} height={36} className="w-9 h-9 object-contain rounded-full" />
          </div>
          <div>
            <p className="text-gray-800 text-sm font-black leading-tight">Parent Portal</p>
            <p className="text-teal-600 text-xs">{SCHOOL.shortName.replace(/ School$/, "")}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-800 text-sm transition-colors"
        >
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-12">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 bg-teal-100 border border-teal-200 text-teal-700 text-xs px-4 py-2 rounded-full mb-5">
            <Users className="w-3.5 h-3.5" /> Logged in as {parentInfo?.name}
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white mb-3">
            Select Your Child
          </h1>
          <p className="text-gray-300 text-sm max-w-md mx-auto">
            Choose which child&apos;s information you&apos;d like to view
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-8 max-w-md w-full text-center">{error}</div>
        )}

        {/* Student cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 w-full max-w-4xl">
          {children.map((c) => (
            <button
              key={c.id}
              onClick={() => selectChild(c)}
              className="bg-white rounded-2xl shadow-lg border border-gray-100/10 p-6 text-left hover:shadow-xl hover:scale-105 transition-all group"
            >
              {/* Student Avatar */}
              <div className="flex items-center gap-4 mb-4">
                <PersonAvatar personId={c.studentId || c.student_id} name={c.name} gender={c.gender} size="md" shape="full" />
                <div className="flex-1">
                  <p className="font-black text-gray-800 text-lg leading-tight">{c.name}</p>
                  <p className="text-teal-600 text-sm font-semibold">{getClassDisplay(c.class)} - {c.section}</p>
                </div>
              </div>

              {/* Student Details */}
              <div className="space-y-2 mb-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Roll No:</span>
                  <span className="font-semibold text-gray-800">{c.rollNo || c.roll_no || "—"}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">School:</span>
                  <span className="font-semibold text-gray-800">{c.school}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Admission No:</span>
                  <span className="font-semibold text-gray-800">{c.admissionNumber || c.admission_number || "—"}</span>
                </div>
              </div>

              {/* View Button */}
              <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                <span className="text-teal-600 font-semibold text-sm group-hover:underline">
                  View Dashboard
                </span>
                <ArrowRight className="w-5 h-5 text-teal-600 group-hover:translate-x-1 transition-transform" />
              </div>
            </button>
          ))}
        </div>

        {children.length === 0 && !error && (
          <div className="text-center py-12">
            <p className="text-gray-300">No children found for this account.</p>
            <p className="text-sm text-gray-400 mt-2">Please contact school administration.</p>
          </div>
        )}
      </div>
    </div>
  );
}
