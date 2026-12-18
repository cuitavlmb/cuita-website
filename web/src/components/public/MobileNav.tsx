"use client";

import { useState } from "react";
import { Menu, X, LogIn } from "lucide-react";

interface MobileNavProps {
  navLinks: { label: string; href: string }[];
  onLoginClick: () => void;
}

export function MobileNav({ navLinks, onLoginClick }: MobileNavProps) {
  const [open, setOpen] = useState(false);

  const handleLinkClick = () => setOpen(false);

  return (
    <>
      {/* Hamburger button — visible on < lg screens */}
      <button
        onClick={() => setOpen(true)}
        className="lg:hidden p-2 text-white hover:bg-white/10 rounded-lg transition-colors"
        aria-label="Open menu"
      >
        <Menu className="w-6 h-6" />
      </button>

      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Slide-in drawer */}
      <div
        className={`fixed top-0 right-0 h-dvh w-72 max-h-dvh bg-[#0f2044] z-50 shadow-2xl transform transition-transform duration-300 lg:hidden flex flex-col overflow-hidden ${
          open ? "translate-x-0" : "translate-x-full invisible"
        }`}
        aria-hidden={!open}
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 flex-shrink-0">
          <p className="text-white font-bold text-sm">Menu</p>
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 text-white hover:bg-white/10 rounded-lg transition-colors"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable content — nav links + login button */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {/* Nav links */}
          <nav className="p-5 space-y-1">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={handleLinkClick}
                className="block px-4 py-3 text-gray-300 hover:text-white hover:bg-white/10 rounded-lg font-medium transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Login button in drawer */}
          <div className="px-5 pb-5">
            <button
              onClick={() => { setOpen(false); onLoginClick(); }}
              className="w-full flex items-center justify-center gap-2 bg-teal-700 hover:bg-teal-600 text-white font-bold px-5 py-3 rounded-lg transition-all shadow-md text-sm"
            >
              <LogIn className="w-4 h-4" />
              Login
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
