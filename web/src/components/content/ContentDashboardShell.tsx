"use client";

import { useState } from "react";
import { SCHOOL } from "@/config/school.config";
import { serverLogout } from "@/lib/clientAuth";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard, FileEdit, Image as ImageIcon, Phone, LogOut, Menu, X, Bell, ChevronRight, Award, Users, Building2, KeyRound,
} from "lucide-react";
import Image from "next/image";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { BrandingSectionEditor } from "./BrandingSectionEditor";
import { HeroSectionEditor } from "./HeroSectionEditor";
import { AboutSectionEditor } from "./AboutSectionEditor";
import { InstitutionsSectionEditor } from "./InstitutionsSectionEditor";
import { LeadershipSectionEditor } from "./LeadershipSectionEditor";
import { WhyChooseUsSectionEditor } from "./WhyChooseUsSectionEditor";
import { ContactSectionEditor } from "./ContactSectionEditor";
import { AccountSettingsForm } from "@/components/super-admin/AccountSettings";
import { ConfirmProvider } from "@/context/ConfirmContext";

type Section = "branding" | "hero" | "about" | "institutions" | "leadership" | "why-choose-us" | "contact" | "account";

interface NavItem {
  key: Section;
  label: string;
  icon: React.ElementType;
  color: string;
}

const NAV: NavItem[] = [
  { key: "branding",      label: "Branding",      icon: Building2,       color: "text-teal-400" },
  { key: "hero",          label: "Home Page",     icon: LayoutDashboard, color: "text-rose-400" },
  { key: "about",         label: "About",         icon: FileEdit,        color: "text-orange-400" },
  { key: "institutions",  label: "Institutions",  icon: Award,           color: "text-blue-400" },
  { key: "leadership",    label: "Leadership",     icon: Users,           color: "text-indigo-400" },
  { key: "why-choose-us", label: "Why Choose Us", icon: ImageIcon,       color: "text-emerald-400" },
  { key: "contact",       label: "Contact Info",  icon: Phone,           color: "text-purple-400" },
  { key: "account",       label: "Change Username/Password", icon: KeyRound, color: "text-rose-300" },
];

export function ContentDashboardShell({ contentName }: { contentName: string }) {
  const router = useRouter();
  const { content } = useWebsiteContent();
  const logoSrc = content.assets.logo || "/images/school-logo.png";
  const [activeSection, setActiveSection] = useState<Section>("hero");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const currentNav = NAV.find((n) => n.key === activeSection)!;

  const handleNav = (key: Section) => {
    setActiveSection(key);
    setMobileSidebarOpen(false);
  };

  const handleLogout = () => {
    void serverLogout();
    localStorage.removeItem("contentUser");
    router.push("/content-login");
  };

  // a plain render function, not a component: a component declared inside another one is rebuilt on every key press and steals the cursor
  const renderSidebar = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-5 border-b border-white/10">
        <div className="w-10 h-10 rounded-full bg-white flex-shrink-0 flex items-center justify-center ring-2 ring-violet-400/50">
          <Image src={logoSrc} alt="Logo" width={36} height={36} className="object-contain rounded-full" />
        </div>
        <div className="min-w-0">
          <p className="text-white font-black text-sm leading-tight truncate">{SCHOOL.shortName.replace(/ School$/, "")}</p>
          <p className="text-violet-300 text-xs truncate">{contentName.split(" ")[0]}</p>
        </div>
      </div>

      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.key;
          return (
            <button
              key={item.key}
              onClick={() => handleNav(item.key)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative
                ${active
                  ? "bg-white text-[#0f1e3d] shadow-sm font-semibold"
                  : "text-gray-300 hover:bg-white/10 hover:text-white"}`}
            >
              <Icon className={`flex-shrink-0 ${active ? item.color : ""}`} style={{ width: 18, height: 18 }} />
              <span className="text-sm flex-1 text-left">{item.label}</span>
              {active && <ChevronRight className="w-3.5 h-3.5 text-violet-500" />}
            </button>
          );
        })}
      </nav>

      <div className="px-2 pb-4 border-t border-white/10 pt-3">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-gray-400 hover:bg-white/10 hover:text-rose-400 transition-all"
        >
          <LogOut style={{ width: 18, height: 18 }} className="flex-shrink-0" />
          <span className="text-sm">Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh bg-gray-50 overflow-hidden">
      <aside className="hidden md:flex flex-col bg-gradient-to-br from-violet-700 to-purple-700 w-56 flex-shrink-0">
        {renderSidebar()}
      </aside>

      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-56 bg-gradient-to-br from-violet-700 to-purple-700 flex flex-col shadow-2xl">
            {renderSidebar()}
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileSidebarOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="bg-white border-b border-gray-200 px-4 md:px-6 py-3 flex items-center justify-between flex-shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              className="md:hidden p-1.5 rounded-lg hover:bg-gray-100"
              onClick={() => setMobileSidebarOpen(true)}
            >
              {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-1.5 text-sm">
              <span className="text-gray-400 hidden sm:inline">Content Manager</span>
              <ChevronRight className="w-3.5 h-3.5 text-gray-300 hidden sm:inline" />
              <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                <currentNav.icon className={`w-4 h-4 ${currentNav.color}`} />
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors">
              <Bell className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 pl-2 border-l border-gray-200">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-600 to-purple-600 flex items-center justify-center text-white text-xs font-black">
                {contentName.charAt(0)}
              </div>
              <div className="hidden sm:block">
                <p className="text-xs font-semibold text-gray-800 leading-tight">{contentName.split(" ")[0]}</p>
                <p className="text-xs text-gray-400">CMS Manager</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 md:p-6">
          {activeSection === "branding"      ? <BrandingSectionEditor />
          : activeSection === "hero"          ? <HeroSectionEditor />
          : activeSection === "about"         ? <AboutSectionEditor />
          : activeSection === "institutions"  ? <InstitutionsSectionEditor />
          : activeSection === "leadership"    ? <LeadershipSectionEditor />
          : activeSection === "why-choose-us" ? <WhyChooseUsSectionEditor />
          : activeSection === "contact"       ? <ContactSectionEditor />
          : activeSection === "account"       ? (
            <ConfirmProvider>
              <AccountSettingsForm apiBase="/api/content/account" accountLabel="content manager" fallbackName={contentName}
                onRenamed={(username) => {
                  // the login page saved {name, username}; keep the username in step with the new login name
                  try {
                    const saved = JSON.parse(localStorage.getItem("contentUser") || "{}");
                    localStorage.setItem("contentUser", JSON.stringify({ ...saved, username }));
                  } catch { /* ignore */ }
                }} />
            </ConfirmProvider>
          )
          : null
          }
        </main>
      </div>
    </div>
  );
}
