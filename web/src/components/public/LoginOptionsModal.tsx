"use client";

import { startTransition } from "react";
import { X, Users, GraduationCap, FileEdit, Shield, BookOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useWebsiteContent } from "@/context/WebsiteContentContext";

interface LoginOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LoginOptionsModal({ isOpen, onClose }: LoginOptionsModalProps) {
  const router = useRouter();
  const { content } = useWebsiteContent();
  const logoSrc = content.assets.logo || "/images/school-logo.png";

  if (!isOpen) return null;

  const handleOptionClick = (path: string) => {
    onClose();
    startTransition(() => { router.push(path); });
  };

  const loginOptions = [
    { label: "Parents",            path: "/parent-login",       icon: Users,         gradient: "from-emerald-500 to-teal-600",   bg: "hover:bg-emerald-50 border-gray-200 hover:border-emerald-400" },
    { label: "Admin/Accountant",   path: "/admin-login",        icon: BookOpen,      gradient: "from-teal-600 to-cyan-600",      bg: "hover:bg-teal-50 border-gray-200 hover:border-teal-400" },
    { label: "Content Management", path: "/content-login",      icon: FileEdit,      gradient: "from-violet-600 to-purple-600",  bg: "hover:bg-violet-50 border-gray-200 hover:border-violet-400" },
    { label: "Teachers",           path: "/teacher-login",      icon: GraduationCap, gradient: "from-orange-500 to-amber-500",   bg: "hover:bg-orange-50 border-gray-200 hover:border-orange-400" },
    { label: "Super Admin",        path: "/super-admin-login",  icon: Shield,        gradient: "from-rose-600 to-red-700",       bg: "hover:bg-rose-50 border-gray-200 hover:border-rose-400" },
  ];

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm relative overflow-hidden max-h-[90dvh] flex flex-col">

        {/* Header */}
        <div className="bg-[#0f2044] px-6 py-4 text-white flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center flex-shrink-0">
              <img src={logoSrc} alt="Logo" className="w-8 h-8 object-contain rounded-full" />
            </div>
            <div>
              <p className="font-black text-sm leading-tight">Login as</p>
              <p className="text-teal-300 text-xs">Select your role</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-lg transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="h-0.5 bg-gradient-to-r from-[#0f2044] via-teal-500 to-[#0f2044] flex-shrink-0" />

        {/* Scrollable content — options + footer */}
        <div className="overflow-y-auto min-h-0">
          {/* Options */}
          <div className="p-4 space-y-2">
            {loginOptions.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.label}
                  onClick={() => handleOptionClick(opt.path)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all duration-150 hover:shadow-md group ${opt.bg}`}
                >
                  <div className={`w-9 h-9 bg-gradient-to-br ${opt.gradient} text-white rounded-lg flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform`}>
                    <Icon style={{ width: 18, height: 18 }} />
                  </div>
                  <span className="font-semibold text-gray-800 text-sm">{opt.label}</span>
                  <span className="ml-auto text-gray-400 group-hover:text-gray-600 text-base">→</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-1.5 pb-4 text-xs text-gray-400">
            <Shield className="w-3 h-3" />
            Secure login
          </div>
        </div>
      </div>
    </div>
  );
}
