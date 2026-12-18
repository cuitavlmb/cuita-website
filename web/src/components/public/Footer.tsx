"use client";

import { useState } from "react";
import { BUILT_BY } from "@/config/school.config";
import { Phone, Mail, Globe } from "lucide-react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";



export function Footer() {
  const { content } = useWebsiteContent();
  const [logoBroken, setLogoBroken] = useState(false);
  const logoSrc = logoBroken ? "/images/school-logo.png" : (content.assets.logo || "/images/school-logo.png");

  return (
    <footer className="bg-[#070e1c] text-gray-300">
      <div className="h-1 bg-gradient-to-r from-[#0f2044] via-teal-500 to-[#0f2044]" />

      <div className="w-full px-4 sm:px-6 md:px-10 lg:px-14 py-12">
        {/* one row on a computer: the school on the left, who built the site on the right; stacked on a phone */}
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-10 mb-10">
          <div className="min-w-0 lg:flex-1">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 mb-5">
              <div className="w-20 h-20 rounded-full bg-white flex items-center justify-center flex-shrink-0 ring-2 ring-teal-500/50 shadow-lg">
                <img
                  src={logoSrc}
                  alt={content.branding.schoolName}
                  className="w-[74px] h-[74px] object-contain rounded-full"
                  onError={() => setLogoBroken(true)}
                />
              </div>
              <div className="min-w-0">
                <p className="font-black text-white text-lg sm:text-xl leading-snug break-words">
                  {content.branding.schoolName}
                </p>
                <p className="text-teal-400 text-sm mt-1.5 font-medium leading-relaxed break-words">{content.branding.footerLocation}</p>
              </div>
            </div>
            <p className="text-gray-400 text-sm leading-relaxed max-w-3xl">
              {content.contact.footerTagline}
            </p>
          </div>

          {/* who built the site */}
          <div className="flex flex-col gap-4 lg:items-end flex-shrink-0" data-testid="built-by">
            <p className="text-sm sm:text-base uppercase tracking-[0.2em] text-teal-400 font-bold">Designed &amp; built by</p>
            <div className="flex items-center gap-4">
              <img src={BUILT_BY.logo} alt={`${BUILT_BY.company} logo`} width={64} height={64} loading="lazy"
                className="w-16 h-16 rounded-xl object-contain bg-white p-1 ring-2 ring-teal-500/60 shadow-md flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-black text-white leading-tight tracking-wide">{BUILT_BY.company}</p>
                <a href={`tel:${BUILT_BY.phone.replace(/[^+\d]/g, "")}`} className="flex items-center gap-1.5 text-xs text-teal-300 hover:text-teal-200 transition-colors mt-1"><Phone className="w-3 h-3" aria-hidden="true" />{BUILT_BY.phone}</a>
                <a href={`mailto:${BUILT_BY.email}`} className="flex items-center gap-1.5 text-xs text-teal-300 hover:text-teal-200 transition-colors mt-0.5 break-all"><Mail className="w-3 h-3 flex-shrink-0" aria-hidden="true" />{BUILT_BY.email}</a>
                <a href={BUILT_BY.website.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-xs text-teal-300 hover:text-teal-200 underline underline-offset-2 transition-colors mt-0.5"><Globe className="w-3 h-3" aria-hidden="true" />{BUILT_BY.website.label}</a>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row justify-between items-center gap-2 text-xs text-gray-400">
          <p>{content.contact.copyright}</p>
          <p className="text-teal-300 font-medium">Empowering Every Child Through Quality Education</p>
        </div>
      </div>
    </footer>
  );
}
