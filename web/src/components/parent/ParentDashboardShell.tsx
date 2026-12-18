"use client";
import { useState, startTransition } from "react";
import { SCHOOL } from "@/config/school.config";
import { serverLogout } from "@/lib/clientAuth";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard, Wallet, BookOpen, Image as ImageIcon, MessageSquare, CalendarOff, Bus,
  NotebookPen, LogOut, Menu, X, GraduationCap, ChevronRight, KeyRound, Eye, EyeOff, AlertCircle, CheckCircle2, CalendarClock, Images,
} from "lucide-react";
import Image from "next/image";
import { SuperAdminDataProvider, useSchoolData, CurrentUser } from "@/context/SuperAdminDataContext";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { ConfirmProvider } from "@/context/ConfirmContext";
import { ParentDashboardHome } from "./ParentDashboardHome";
import { ParentFeeDetails } from "./ParentFeeDetails";
import { ParentAcademics } from "./ParentAcademics";
import { ParentEventsGallery } from "./ParentEventsGallery";
import { ParentMessages } from "./ParentMessages";
import { ParentLeaves } from "./ParentLeaves";
import { ParentTransportDetails } from "./ParentTransportDetails";
import { ParentHomework } from "./ParentHomework";
import { ParentUpcomingExams } from "./ParentUpcomingExams";
import { ParentNotificationBell } from "./ParentNotificationBell";
import { Gallery } from "@/components/shared/Gallery";
import PersonAvatar from "@/components/shared/PersonAvatar";

type Section = "dashboard" | "fees" | "academics" | "upcoming-exams" | "gallery" | "homework" | "events" | "remarks" | "leaves" | "transport";

interface NavItem { key: Section; label: string; icon: React.ElementType; color: string; }

const NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard",              icon: LayoutDashboard, color: "text-blue-600" },
  { key: "fees",       label: "Fee Details",            icon: Wallet,          color: "text-emerald-600" },
  { key: "academics",  label: "Academics",              icon: BookOpen,        color: "text-teal-600" },
  { key: "upcoming-exams", label: "Upcoming Exams",     icon: CalendarClock,   color: "text-cyan-600" },
  { key: "homework",   label: "Home Work",              icon: NotebookPen,     color: "text-emerald-600" },
  { key: "transport",  label: "Transport",              icon: Bus,             color: "text-blue-600" },
  { key: "remarks",    label: "Remarks & Complaints",   icon: MessageSquare,   color: "text-teal-600" },
  { key: "gallery",    label: "Gallery",                icon: Images,          color: "text-rose-600" },
  { key: "events",     label: "Events & Photos",        icon: ImageIcon,       color: "text-rose-600" },
  { key: "leaves",     label: "Leaves",                 icon: CalendarOff,     color: "text-orange-600" },
];

function getClassDisplay(classId: string) {
  if (classId === "BBS") return "BBS";
  if (classId === "LKG") return "LKG";
  if (classId === "UKG") return "UKG";
  return `Class ${classId}`;
}

function LoadingScreen({ label }: { label?: string }) {
  return (
    <div className="fixed inset-0 bg-[#0f1e3d] flex flex-col items-center justify-center gap-4">
      <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-2xl">
        <GraduationCap className="w-8 h-8 text-[#0f1e3d]" />
      </div>
      <p className="text-white font-bold">{label || "Loading…"}</p>
      <div className="w-48 h-1 bg-white/20 rounded-full overflow-hidden">
        <div className="h-full bg-teal-500 rounded-full animate-pulse" style={{ width: "60%" }} />
      </div>
    </div>
  );
}

function DBStatusBanner() {
  const { error, loading, students, refreshAll } = useSchoolData();
  if (loading) {
    return (
      <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 flex items-center gap-3 text-xs text-blue-700">
        <span className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin flex-shrink-0" />
        Connecting to database…
      </div>
    );
  }
  if (error) {
    return (
      <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 flex items-center gap-3 text-xs text-rose-700">
        <span className="font-bold">⚠ DB unreachable:</span> {error}
        <button onClick={refreshAll} className="ml-auto px-2 py-1 bg-rose-600 text-white rounded font-semibold hover:bg-rose-700 flex-shrink-0">Retry</button>
      </div>
    );
  }
  if (students.length === 0) {
    return (
      <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-3 text-xs text-amber-700">
        <span className="font-bold">ℹ Student record not found</span> — contact the school office.
        <button onClick={refreshAll} className="ml-auto px-2 py-1 bg-amber-600 text-white rounded font-semibold hover:bg-amber-700 flex-shrink-0">Refresh</button>
      </div>
    );
  }
  return null;
}

function ChangePasswordModal({ phone, onClose }: { phone: string; onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword,     setNewPassword]     = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd,  setShowPwd]  = useState(false);
  const [error,    setError]    = useState("");
  const [success,  setSuccess]  = useState(false);
  const [loading,  setLoading]  = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) { setError("New password and confirmation do not match."); return; }
    if (newPassword.length < 4) { setError("New password must be at least 4 characters."); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/parent/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { setError(data.error || "Could not change password."); setLoading(false); return; }
      setSuccess(true);
      setLoading(false);
    } catch {
      setError("Could not reach the server. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#0f1e3d] to-[#1a3a6e] px-5 py-4 flex items-center gap-3 text-white">
          <KeyRound className="w-5 h-5" />
          <h3 className="font-black">Change Password</h3>
        </div>
        {success ? (
          <div className="p-5 space-y-4 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <p className="text-sm text-gray-700 font-semibold">Your password has been updated.</p>
            <button onClick={onClose} className="w-full bg-teal-600 hover:bg-teal-700 text-white py-2.5 rounded-xl text-sm font-semibold">Done</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Current Password</label>
              <input type={showPwd ? "text" : "password"} value={currentPassword} onChange={e=>{setCurrentPassword(e.target.value);setError("");}}
                className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400" required autoFocus />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">New Password</label>
              <div className="relative">
                <input type={showPwd ? "text" : "password"} value={newPassword} onChange={e=>{setNewPassword(e.target.value);setError("");}}
                  className="w-full px-3 py-2.5 pr-10 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400" required />
                <button type="button" onClick={()=>setShowPwd(!showPwd)} aria-label={showPwd ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Confirm New Password</label>
              <input type={showPwd ? "text" : "password"} value={confirmPassword} onChange={e=>{setConfirmPassword(e.target.value);setError("");}}
                className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400" required />
            </div>
            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={onClose} className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={loading} className="flex-1 bg-teal-600 hover:bg-teal-700 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-70">
                {loading ? "Saving…" : "Update"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function ParentDashboardInner({ logoutHref }: { logoutHref: string }) {
  const router = useRouter();
  const { currentUser, students } = useSchoolData();
  const { content } = useWebsiteContent();
  const logoSrc = content.assets.logo || "/images/school-logo.png";
  const [activeSection, setActiveSection] = useState<Section>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  const student = students[0] || null;
  const currentNav = NAV.find(n => n.key === activeSection)!;
  const initials = student ? student.name.charAt(0).toUpperCase() : currentUser.name.charAt(0).toUpperCase();

  const handleNav = (key: Section) => {
    setActiveSection(key);
    setMobileSidebarOpen(false);
  };

  const handleLogout = () => {
    void serverLogout();
    if (typeof window !== "undefined") localStorage.removeItem("parentUser");
    startTransition(() => router.push(logoutHref));
  };

  const handleSwitchStudent = () => {
    startTransition(() => router.push("/parent-student-select"));
  };

  // a plain render function, not a component: a component declared inside another one is rebuilt on every key press and steals the cursor
  const renderSidebar = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className={`flex items-center gap-3 px-4 py-5 border-b border-white/10 ${sidebarOpen ? "" : "justify-center"}`}>
        <div className="w-10 h-10 rounded-full bg-white flex-shrink-0 flex items-center justify-center">
          <Image src={logoSrc} alt="Logo" width={36} height={36} className="w-9 h-9 object-contain rounded-full" />
        </div>
        {sidebarOpen && (
          <div className="min-w-0">
            <p className="text-white font-black text-sm leading-tight truncate">Parent Portal</p>
            <p className="text-teal-300 text-xs">{SCHOOL.shortName.replace(/ School$/, "")}</p>
          </div>
        )}
      </div>

      {/* Student Info */}
      {sidebarOpen && student && (
        <div className="px-3 py-3 border-b border-white/10">
          <div className="bg-white/10 rounded-lg p-3">
            <p className="text-xs text-teal-300 mb-1">Viewing:</p>
            <p className="text-white font-semibold text-sm">{student.name}</p>
            <p className="text-teal-200 text-xs">{getClassDisplay(student.class)} - {student.section}</p>
            {(currentUser.parentSiblingCount ?? 1) > 1 && (
              <button
                onClick={handleSwitchStudent}
                className="mt-2 w-full text-xs bg-white/20 hover:bg-white/30 text-white py-1.5 rounded transition-colors"
              >
                Switch Student
              </button>
            )}
          </div>
        </div>
      )}

      {/* Nav items */}
      <nav className="flex-1 px-2 py-2 space-y-0.5 overflow-y-auto">
        {NAV.map(item => {
          const Icon = item.icon;
          const active = activeSection === item.key;
          return (
            <button
              key={item.key}
              onClick={() => handleNav(item.key)}
              title={!sidebarOpen ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative
                ${active
                  ? "bg-white text-teal-700 shadow-sm font-semibold"
                  : "text-gray-300 hover:bg-white/10 hover:text-white"
                } ${!sidebarOpen ? "justify-center" : ""}`}
            >
              <Icon className={`flex-shrink-0 ${active ? item.color : ""}`} style={{ width: 18, height: 18 }} />
              {sidebarOpen && (
                <>
                  <span className="text-sm flex-1 text-left">{item.label}</span>
                  {active && <ChevronRight className="w-3.5 h-3.5 text-teal-600" />}
                </>
              )}
            </button>
          );
        })}
      </nav>

      {/* Change Password / Logout */}
      <div className="px-2 pb-4 border-t border-white/10 pt-3 space-y-0.5">
        <button
          onClick={() => { setShowChangePassword(true); setMobileSidebarOpen(false); }}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-400 hover:bg-white/10 hover:text-white transition-all ${!sidebarOpen ? "justify-center" : ""}`}
          title={!sidebarOpen ? "Change Password" : undefined}
        >
          <KeyRound style={{ width: 18, height: 18 }} className="flex-shrink-0" />
          {sidebarOpen && <span className="text-sm">Change Password</span>}
        </button>
        <button
          onClick={handleLogout}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-400 hover:bg-white/10 hover:text-rose-400 transition-all ${!sidebarOpen ? "justify-center" : ""}`}
          title={!sidebarOpen ? "Logout" : undefined}
        >
          <LogOut style={{ width: 18, height: 18 }} className="flex-shrink-0" />
          {sidebarOpen && <span className="text-sm">Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh bg-gray-50 overflow-hidden">
      {/* Desktop sidebar */}
      <aside className={`hidden md:flex flex-col bg-gradient-to-b from-[#0f1e3d] to-[#1a3a6e] transition-all duration-300 flex-shrink-0 ${sidebarOpen ? "w-56" : "w-16"}`}>
        {renderSidebar()}
      </aside>

      {/* Mobile sidebar overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-56 bg-gradient-to-b from-[#0f1e3d] to-[#1a3a6e] flex flex-col shadow-2xl">
            {renderSidebar()}
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileSidebarOpen(false)} />
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="bg-white border-b border-gray-200 px-4 md:px-6 py-3 flex items-center justify-between flex-shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <button className="md:hidden p-1.5 rounded-lg hover:bg-gray-100 text-gray-600" onClick={() => setMobileSidebarOpen(true)}>
              <Menu className="w-5 h-5" />
            </button>
            <button className="hidden md:flex p-1.5 rounded-lg hover:bg-gray-100 text-gray-600" onClick={() => setSidebarOpen(!sidebarOpen)}>
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-1.5 text-sm">
              <span className="text-gray-400 hidden sm:inline">Parent Portal</span>
              <ChevronRight className="w-3.5 h-3.5 text-gray-300 hidden sm:inline" />
              <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                <currentNav.icon className={`w-4 h-4 ${currentNav.color}`} />
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ParentNotificationBell />
            <div className="flex items-center gap-2 pl-2 border-l border-gray-200">
              {student ? (
                <PersonAvatar personId={student.studentId} name={student.name} gender={student.gender} size="sm" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-400 to-blue-500 flex items-center justify-center text-white text-xs font-black">
                  {initials}
                </div>
              )}
              <div className="hidden sm:block">
                <p className="text-xs font-semibold text-gray-800 leading-tight">{student?.name || currentUser.name}</p>
                <p className="text-xs text-gray-400">{student ? `${getClassDisplay(student.class)} - ${student.section}` : "Parent"}</p>
              </div>
            </div>
          </div>
        </header>

        <DBStatusBanner />

        {/* Page content */}
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 md:p-6">
          {activeSection === "dashboard" && <ParentDashboardHome onViewEvents={() => handleNav("events")} />}
          {activeSection === "fees"      && <ParentFeeDetails />}
          {activeSection === "academics" && <ParentAcademics />}
          {activeSection === "upcoming-exams" && <ParentUpcomingExams />}
          {activeSection === "homework"  && <ParentHomework />}
          {activeSection === "transport" && <ParentTransportDetails />}
          {activeSection === "events"    && <ParentEventsGallery />}
          {activeSection === "gallery"   && <Gallery />}
          {activeSection === "remarks"   && (
            <ParentMessages
              studentId={currentUser.parentChildId!}
              parentPhone={currentUser.parentPhone!}
              parentName={currentUser.name}
              classTeacherName={student?.classTeacherName ?? null}
            />
          )}
          {activeSection === "leaves"    && (
            <ParentLeaves
              studentId={currentUser.parentChildId!}
              studentName={student?.name || currentUser.name}
              classSection={student ? `${student.class}-${student.section}` : ""}
              classTeacherName={student?.classTeacherName ?? null}
            />
          )}
        </main>
      </div>
      {showChangePassword && <ChangePasswordModal phone={currentUser.parentPhone!} onClose={() => setShowChangePassword(false)} />}
    </div>
  );
}

export function ParentDashboardShell({ currentParent, logoutHref }: { currentParent: { name: string; phone: string; childId: number; siblingCount?: number }; logoutHref: string }) {
  const currentUser: CurrentUser = { name: currentParent.name, role: "parent", parentPhone: currentParent.phone, parentChildId: currentParent.childId, parentSiblingCount: currentParent.siblingCount };
  return (
    <SuperAdminDataProvider currentUser={currentUser}>
      <ConfirmProvider>
        <ParentDashboardInner logoutHref={logoutHref} />
      </ConfirmProvider>
    </SuperAdminDataProvider>
  );
}

export { LoadingScreen as ParentDashboardLoadingScreen };
