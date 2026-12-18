"use client";
import { useState } from "react";
import Image from "next/image";
import { useWebsiteContent } from "@/context/WebsiteContentContext";

// The school's logo and FULL name at the top of every login page, so all five logins look the same.
// The logo sits in a white rounded tile and is shown whole (object-contain, nothing clipped).
export function LoginBrand() {
  const { content } = useWebsiteContent();
  const [broken, setBroken] = useState(false);          // the stored logo file is missing: show the one that ships with the app
  const logoSrc = broken ? "/images/school-logo.png" : (content.assets.logo || "/images/school-logo.png");
  return (
    <div className="flex flex-col items-center text-center mb-6">
      <div className="w-24 h-24 rounded-2xl bg-white p-1.5 shadow-2xl ring-4 ring-white/20 mb-4 flex items-center justify-center overflow-hidden" data-testid="login-logo">
        <Image src={logoSrc} alt={content.branding.schoolName || "School logo"} width={84} height={84} className="w-full h-full object-contain" onError={() => setBroken(true)} />
      </div>
      <h1 className="text-white font-black text-lg sm:text-xl leading-snug max-w-sm break-words" data-testid="login-school-name">
        {content.branding.schoolName}
      </h1>
    </div>
  );
}
