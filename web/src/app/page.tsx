"use client";

import { useState } from "react";
import { Header } from "@/components/public/Header";
import { LoginOptionsModal } from "@/components/public/LoginOptionsModal";
import { Hero } from "@/components/public/Hero";
import { Stats } from "@/components/public/Stats";
import { AboutSchool } from "@/components/public/AboutSchool";
import { Leadership } from "@/components/public/Leadership";
import { OurClasses } from "@/components/public/OurClasses";
import { Facilities } from "@/components/public/Facilities";
import { Contact } from "@/components/public/Contact";
import { Footer } from "@/components/public/Footer";

export default function HomePage() {
  const [showLoginOptions, setShowLoginOptions] = useState(false);

  return (
    <div className="min-h-screen bg-white">
      <Header onLoginClick={() => setShowLoginOptions(true)} />
      <LoginOptionsModal
        isOpen={showLoginOptions}
        onClose={() => setShowLoginOptions(false)}
      />
      <Hero />
      <Stats />
      <AboutSchool />
      <Leadership />
      <OurClasses />
      <Facilities />
      <Contact />
      <Footer />
    </div>
  );
}
