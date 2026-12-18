"use client";
import { useState, startTransition } from "react";
import { SCHOOL } from "@/config/school.config";
import { serverLogout } from "@/lib/clientAuth";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard, Users, GraduationCap, BarChart3, BookOpen,
  Bus, ClipboardCheck, CalendarOff, FileText, LogOut, Menu, X,
  ShieldCheck, ChevronRight,
  Search, UserRound, Wallet, Calendar,
  KeyRound, Eye, EyeOff, AlertCircle, CheckCircle2,
  Inbox, BellRing, Images,
} from "lucide-react";
import Image from "next/image";
import { SuperAdminDataProvider, useSchoolData, CurrentUser } from "@/context/SuperAdminDataContext";
import PersonAvatar from "@/components/shared/PersonAvatar";
import { AccountSettings } from "@/components/super-admin/AccountSettings";
import { ConfirmProvider } from "@/context/ConfirmContext";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { SuperAdminDashboardOverview }  from "@/components/super-admin/DashboardOverview";
import StudentsSection                  from "@/components/super-admin/StudentsSection";
import { TeacherManagement }            from "@/components/super-admin/TeacherManagement";
import { StaffManagement }              from "@/components/super-admin/StaffManagement";
import { TransportManagement }          from "@/components/super-admin/TransportManagement";
import { FinanceManagement }            from "@/components/super-admin/FinanceManagement";
import { ReportsManagement }            from "@/components/super-admin/ReportsManagement";
import { FeeStructureManagement }       from "@/components/super-admin/FeeStructureManagement";
import { AcademicsManagement }          from "@/components/super-admin/AcademicsManagement";
import { AttendanceManagement }         from "@/components/super-admin/AttendanceManagement";
import { TeacherAttendance }           from "@/components/super-admin/TeacherAttendance";
import { TriggerNotification }         from "@/components/super-admin/TriggerNotification";
import { Gallery }                     from "@/components/shared/Gallery";
import { SalaryManagement }            from "@/components/super-admin/SalaryManagement";
import { ReminderBell }                from "@/components/super-admin/ReminderBell";
import { ExamManagement }              from "@/components/super-admin/ExamManagement";
import { LeaveManagement }              from "@/components/super-admin/LeaveManagement";
import { EventsAndCalendar }            from "@/components/super-admin/EventsAndCalendar";
import { Enquiries }                    from "@/components/super-admin/Enquiries";

// ── Types ──────────────────────────────────────────────────────────────────────
type Section =
  | "dashboard" | "students" | "teachers" | "staffs" | "finance" | "reports"
  | "academics" | "transportation" | "attendance" | "teacher-attendance" | "salary" | "leaves" | "exams"
  | "events-calendar" | "fee-structure" | "enquiries" | "trigger-notification" | "gallery" | "account";

interface NavItem { key: Section; label: string; icon: React.ElementType; color: string; }

// ── Nav config ────────────────────────────────────────────────────────────────
const NAV: NavItem[] = [
  { key:"dashboard",       label:"Dashboard",                  icon:LayoutDashboard, color:"text-rose-400"    },
  { key:"students",        label:"Students",                   icon:Users,           color:"text-blue-400"    },
  { key:"teachers",        label:"Teachers",                   icon:GraduationCap,   color:"text-emerald-400" },
  { key:"staffs",          label:"Staffs",                     icon:UserRound,       color:"text-sky-400"     },
  { key:"finance",         label:"Finance Management",         icon:Wallet,          color:"text-yellow-500"  },
  { key:"salary",          label:"Salary",                     icon:Wallet,          color:"text-lime-400"    },
  { key:"reports",         label:"Reports",                    icon:BarChart3,       color:"text-amber-400"   },
  { key:"fee-structure",   label:"Fee Structure",              icon:Wallet,          color:"text-green-500"   },
  { key:"academics",       label:"Academics",                  icon:BookOpen,        color:"text-indigo-400"  },
  { key:"transportation",  label:"Transportation",             icon:Bus,             color:"text-teal-400"    },
  { key:"attendance",      label:"Attendance",                 icon:ClipboardCheck,  color:"text-purple-400"  },
  { key:"teacher-attendance", label:"Teacher/Staff Attendance",   icon:UserRound,       color:"text-fuchsia-400" },
  { key:"leaves",          label:"Leaves",                     icon:CalendarOff,     color:"text-orange-400"  },
  { key:"exams",           label:"Exams",                      icon:FileText,        color:"text-cyan-400"    },
  { key:"enquiries",       label:"Admission Enquiries",        icon:Inbox,           color:"text-pink-400"    },
  { key:"trigger-notification", label:"Trigger Notification", icon:BellRing,        color:"text-red-400"     },
  { key:"gallery",         label:"Gallery",                    icon:Images,          color:"text-rose-300"    },
  { key:"events-calendar", label:"Events & Academic Calendar", icon:Calendar,        color:"text-violet-400"  },
  { key:"account",        label:"Change Username/Password",   icon:KeyRound,        color:"text-rose-400"    },
];

/** The same list with the item `key` moved to the last but one place. */
function secondToLast<T extends { key: string }>(items: T[], key: string): T[] {
  const it = items.find(i => i.key === key);
  if (!it || items.length < 2) return items;
  const rest = items.filter(i => i.key !== key);
  return [...rest.slice(0, -1), it, rest[rest.length - 1]];
}

// ── Loading Screen ────────────────────────────────────────────────────────────
function LoadingScreen({ label }: { label?: string }) {
  return (
    <div className="fixed inset-0 bg-[#0f1e3d] flex flex-col items-center justify-center gap-4">
      <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-2xl">
        <ShieldCheck className="w-8 h-8 text-[#0f1e3d]" />
      </div>
      <p className="text-white font-bold">{label || "Loading…"}</p>
      <div className="w-48 h-1 bg-white/20 rounded-full overflow-hidden">
        <div className="h-full bg-rose-500 rounded-full animate-pulse" style={{width:"60%"}} />
      </div>
    </div>
  );
}

// ── DB Status Banner ──────────────────────────────────────────────────────────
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
        <span className="font-bold">⚠ DB unreachable:</span> {error}.
        <span className="text-rose-500">Go to GCP Console → Cloud SQL → Start instance &amp; add your IP to Authorized Networks.</span>
        <button onClick={refreshAll} className="ml-auto px-2 py-1 bg-rose-600 text-white rounded font-semibold hover:bg-rose-700 flex-shrink-0">Retry</button>
      </div>
    );
  }
  if (students.length === 0) {
    return (
      <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-3 text-xs text-amber-700">
        <span className="font-bold">ℹ DB connected</span> — no students found. Add students or check if data was seeded.
        <button onClick={refreshAll} className="ml-auto px-2 py-1 bg-amber-600 text-white rounded font-semibold hover:bg-amber-700 flex-shrink-0">Refresh</button>
      </div>
    );
  }
  return null;
}

// ── Save Error Toast ──────────────────────────────────────────────────────────
function SaveErrorToast() {
  const { saveError, saveErrorTitle, clearSaveError } = useSchoolData();
  if (!saveError) return null;
  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-3 bg-rose-700 text-white px-5 py-3 rounded-2xl shadow-2xl max-w-lg w-[calc(100%-2rem)]">
      <span className="text-lg">⚠</span>
      <div className="flex-1 text-sm">
        <p className="font-bold leading-tight">{saveErrorTitle}</p>
        <p className="text-rose-200 text-xs mt-0.5">{saveError}</p>
      </div>
      <button onClick={clearSaveError} aria-label="Dismiss message" className="text-rose-200 hover:text-white text-lg leading-none flex-shrink-0">✕</button>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
function ChangePasswordModal({ staffDbId, onClose }: { staffDbId: number; onClose: () => void }) {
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
      const res = await fetch("/api/accountant/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffDbId, currentPassword, newPassword }),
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
            <button onClick={onClose} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-sm font-semibold">Done</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Current Password</label>
              <input type={showPwd ? "text" : "password"} value={currentPassword} onChange={e=>{setCurrentPassword(e.target.value);setError("");}}
                className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-blue-400" required autoFocus />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">New Password</label>
              <div className="relative">
                <input type={showPwd ? "text" : "password"} value={newPassword} onChange={e=>{setNewPassword(e.target.value);setError("");}}
                  className="w-full px-3 py-2.5 pr-10 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-blue-400" required />
                <button type="button" onClick={()=>setShowPwd(!showPwd)} aria-label={showPwd ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Confirm New Password</label>
              <input type={showPwd ? "text" : "password"} value={confirmPassword} onChange={e=>{setConfirmPassword(e.target.value);setError("");}}
                className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-blue-400" required />
            </div>
            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-red-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={onClose} className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-semibold hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={loading} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-70">
                {loading ? "Saving…" : "Update"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function DashboardShellInner({ logoutHref, onRenamed }: { logoutHref: string; onRenamed: (name: string) => void }) {
  const router = useRouter();
  const { currentUser, staffs } = useSchoolData();
  const { content } = useWebsiteContent();
  const logoSrc = content.assets.logo || "/images/school-logo.png";
  const isSuperAdmin = currentUser.role === "super_admin";
  const staffProfile = staffs.find(s => s.id === currentUser.staffDbId) || null;
  const [activeSection,     setActiveSection]     = useState<Section>("dashboard");
  const [sidebarOpen,       setSidebarOpen]       = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [navSearch,         setNavSearch]         = useState("");
  const [showChangePassword, setShowChangePassword] = useState(false);

  const currentNav    = NAV.find(n=>n.key===activeSection)!;

  // An accountant works with money, students and transport; managing teachers, staff and academics is for the super admin
  // (the server refuses those calls for an accountant as well - see src/lib/policy.ts).
  // Events & Academic Calendar is always the last but one item of the menu, whichever items this login has
  const allowedNav = secondToLast(isSuperAdmin ? NAV : NAV.filter(n => n.key !== "account" && n.key !== "salary"), "events-calendar");   // salary: super admin only
  const filteredNav = navSearch.trim()
    ? allowedNav.filter(n=>n.label.toLowerCase().includes(navSearch.toLowerCase()))
    : allowedNav;

  const handleNav = (key: Section) => {
    setActiveSection(key);
    setMobileSidebarOpen(false);
  };

  // a plain render function, not a component: a component declared inside another one is rebuilt on every key press and steals the cursor
  const renderSidebar = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className={`flex items-center gap-3 px-4 py-5 border-b border-white/10 ${sidebarOpen?"":"justify-center"}`}>
        <div className="w-10 h-10 rounded-full bg-white flex-shrink-0 flex items-center justify-center ring-2 ring-rose-400/50">
          <Image src={logoSrc} alt="Logo" width={36} height={36} className="rounded-full object-contain" />
        </div>
        {sidebarOpen && (
          <div className="min-w-0">
            <p className="text-white font-black text-sm leading-tight truncate">{SCHOOL.shortName.replace(/ School$/, "")}</p>
            <p className="text-rose-300 text-xs truncate">{isSuperAdmin ? currentUser.name : "Accountant"}</p>
          </div>
        )}
      </div>

      {/* Search */}
      {sidebarOpen && (
        <div className="px-3 py-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input value={navSearch} onChange={e=>setNavSearch(e.target.value)} placeholder="Search module..."
              className="w-full bg-white/10 text-white text-xs pl-8 pr-3 py-2 rounded-lg placeholder-gray-400 focus:outline-none focus:bg-white/15" />
          </div>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 px-2 py-2 space-y-0.5 overflow-y-auto">
        {filteredNav.map(item => {
          const Icon = item.icon;
          const active = activeSection === item.key;
          return (
            <button key={item.key} onClick={()=>handleNav(item.key)} title={!sidebarOpen?item.label:undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative
                ${active?"bg-white text-[#0f1e3d] shadow-sm font-semibold":"text-gray-300 hover:bg-white/10 hover:text-white"}
                ${!sidebarOpen?"justify-center":""}`}>
              <Icon className={`flex-shrink-0 ${active?item.color:""}`} style={{width:18,height:18}} />
              {sidebarOpen && (
                <>
                  <span className="text-sm flex-1 text-left">{item.label}</span>
                  {active && <ChevronRight className="w-3.5 h-3.5 text-rose-500" />}
                </>
              )}
            </button>
          );
        })}
      </nav>

      {/* Change Password (Accountant only) / Logout */}
      <div className="px-2 pb-4 border-t border-white/10 pt-3 space-y-0.5">
        {!isSuperAdmin && (
          <button onClick={()=>{ setShowChangePassword(true); setMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-400 hover:bg-white/10 hover:text-white transition-all ${!sidebarOpen?"justify-center":""}`}
            title={!sidebarOpen?"Change Password":undefined}>
            <KeyRound style={{width:18,height:18}} className="flex-shrink-0" />
            {sidebarOpen && <span className="text-sm">Change Password</span>}
          </button>
        )}
        <button onClick={()=>{ void serverLogout(); if(typeof window!=="undefined"){ localStorage.removeItem("superAdminLoggedIn"); localStorage.removeItem("accountantUser"); } startTransition(()=>router.push(logoutHref)); }}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-400 hover:bg-white/10 hover:text-rose-400 transition-all ${!sidebarOpen?"justify-center":""}`}
          title={!sidebarOpen?"Logout":undefined}>
          <LogOut style={{width:18,height:18}} className="flex-shrink-0" />
          {sidebarOpen && <span className="text-sm">Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh bg-gray-50 overflow-hidden">
      {/* Desktop sidebar */}
      <aside className={`hidden md:flex flex-col bg-[#0f1e3d] transition-all duration-300 flex-shrink-0 ${sidebarOpen?"w-56":"w-16"}`}>
        {renderSidebar()}
      </aside>

      {/* Mobile sidebar overlay */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-56 bg-[#0f1e3d] flex flex-col shadow-2xl">{renderSidebar()}</div>
          <div className="flex-1 bg-black/50" onClick={()=>setMobileSidebarOpen(false)} />
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="bg-white border-b border-gray-200 px-4 md:px-6 py-3 flex items-center justify-between flex-shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <button aria-label="Open menu" className="md:hidden p-1.5 rounded-lg hover:bg-gray-100 text-gray-600" onClick={()=>setMobileSidebarOpen(true)}><Menu className="w-5 h-5" /></button>
            <button aria-label="Show or hide the sidebar" className="hidden md:flex p-1.5 rounded-lg hover:bg-gray-100 text-gray-600" onClick={()=>setSidebarOpen(!sidebarOpen)}>
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-1.5 text-sm">
              <span className="text-gray-400 hidden sm:inline">{isSuperAdmin ? currentUser.name : "Accountant"}</span>
              <ChevronRight className="w-3.5 h-3.5 text-gray-300 hidden sm:inline" />
              <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                <currentNav.icon className={`w-4 h-4 ${currentNav.color}`} />
                {currentNav.label}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ReminderBell />
            <div className="flex items-center gap-2 pl-2 border-l border-gray-200">
              <PersonAvatar personId={staffProfile?.staffId} name={currentUser.name} size="sm" />
              <div className="hidden sm:block">
                <p className="text-xs font-semibold text-gray-800 leading-tight">{currentUser.name}</p>
                <p className="text-xs text-gray-400">{isSuperAdmin ? "Full Access" : "Accountant Access"}</p>
              </div>
            </div>
          </div>
        </header>

        {/* DB status banner */}
        <DBStatusBanner />
        <SaveErrorToast />

        {/* Page content */}
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 md:p-6">
          {activeSection === "dashboard"        && <SuperAdminDashboardOverview onViewEvents={() => handleNav("events-calendar")} />}
          {activeSection === "students"         && <StudentsSection />}
          {activeSection === "teachers"         && <TeacherManagement />}
          {activeSection === "staffs"           && <StaffManagement />}
          {activeSection === "finance"          && <FinanceManagement defaultTab="overview" />}
          {activeSection === "reports"          && <ReportsManagement />}
          {activeSection === "fee-structure"    && <FeeStructureManagement />}
          {activeSection === "academics"        && <AcademicsManagement />}
          {activeSection === "transportation"   && <TransportManagement />}
          {activeSection === "attendance"       && <AttendanceManagement />}
          {activeSection === "teacher-attendance" && <TeacherAttendance />}
          {activeSection === "salary"           && isSuperAdmin && <SalaryManagement />}
          {activeSection === "leaves"           && <LeaveManagement />}
          {activeSection === "exams"            && <ExamManagement />}
          {activeSection === "events-calendar"  && <EventsAndCalendar />}
          {activeSection === "trigger-notification" && <TriggerNotification />}
          {activeSection === "gallery"          && <Gallery manage />}
          {activeSection === "enquiries"        && <Enquiries />}
          {activeSection === "account" && isSuperAdmin && <AccountSettings onRenamed={onRenamed} />}
        </main>
      </div>
      {showChangePassword && currentUser.staffDbId != null && (
        <ChangePasswordModal staffDbId={currentUser.staffDbId} onClose={() => setShowChangePassword(false)} />
      )}
    </div>
  );
}

// ── Shell entry point — wraps data/confirm providers around the dashboard ──────
export function DashboardShell({ currentUser, logoutHref, onRenamed }: { currentUser: CurrentUser; logoutHref: string; onRenamed?: (name: string) => void }) {
  return (
    <SuperAdminDataProvider currentUser={currentUser}>
      <ConfirmProvider>
        <DashboardShellInner logoutHref={logoutHref} onRenamed={onRenamed ?? (() => {})} />
      </ConfirmProvider>
    </SuperAdminDataProvider>
  );
}

export { LoadingScreen as DashboardShellLoadingScreen };
