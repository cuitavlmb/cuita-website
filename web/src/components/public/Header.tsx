"use client";

import { LogIn } from "lucide-react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { MobileNav } from "./MobileNav";

interface HeaderProps {
  onLoginClick: () => void;
}

export function Header({ onLoginClick }: HeaderProps) {
  const { content } = useWebsiteContent();
  const logoSrc = content.assets.logo || "/images/school-logo.png";

  const navLinks = [
    { label: "Home",         href: "#home" },
    { label: "About",        href: "#about" },
    { label: "Institutions", href: "#institutions" },
    { label: "Facilities",   href: "#facilities" },
    { label: "Contact",      href: "#contact" },
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#0f2044] shadow-2xl border-b-4 border-teal-500">
      <div className="w-full px-4 sm:px-6 md:px-10 lg:px-14 py-3 flex items-center justify-between gap-2 sm:gap-4">

        {/* LEFT — Logo + Name */}
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <div className="w-12 h-12 sm:w-16 sm:h-16 lg:w-[84px] lg:h-[84px] rounded-full bg-white flex items-center justify-center shadow-lg ring-2 sm:ring-4 ring-teal-400/60 flex-shrink-0">
            <img
              src={logoSrc}
              alt={content.branding.schoolName}
              className="w-10 h-10 sm:w-14 sm:h-14 lg:w-[78px] lg:h-[78px] object-contain rounded-full"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-white font-bold uppercase tracking-tight leading-snug text-[10px] sm:text-xs md:text-sm lg:text-base break-words">
              {content.branding.schoolName}
            </h1>
            <p className="text-teal-300 text-[10px] sm:text-xs font-semibold mt-0.5 sm:mt-1 tracking-wide break-words">
              {content.branding.tagline.toUpperCase()}
            </p>
            <p className="text-gray-400 text-[10px] sm:text-xs mt-0.5 break-words">
              {content.branding.headerAddress} &nbsp;|&nbsp; Estd. {content.branding.establishedYear}
            </p>
          </div>
        </div>

        {/* RIGHT — Nav links + Login button grouped together */}
        <div className="flex items-center gap-4 sm:gap-6 lg:gap-8 flex-shrink-0">

          {/* Desktop nav — hidden on small screens */}
          <nav className="hidden lg:flex items-center gap-6 xl:gap-8">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="text-gray-200 hover:text-teal-400 text-base font-bold tracking-wide transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Login button — desktop only; mobile uses the drawer's login button */}
          <button
            onClick={onLoginClick}
            className="hidden lg:flex items-center gap-2 bg-teal-700 hover:bg-teal-600 text-white font-bold px-5 py-2.5 rounded-lg transition-all shadow-md text-sm whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            <span>Login</span>
          </button>

          {/* Mobile hamburger — visible only on < lg */}
          <MobileNav navLinks={navLinks} onLoginClick={onLoginClick} />
        </div>

      </div>
    </header>
  );
}
