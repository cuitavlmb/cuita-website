"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { defaultWebsiteContent } from "@/config/websiteDefaults";

export interface HeroSection {
  title: string;
  stats: { label: string; value: string }[];
}

export interface WebsiteAssets {
  logo: string | null;
  photos: string[];
}

export interface InstitutionStage {
  id: string;
  ageRange: string;
  title: string;
  description: string;
}

export interface WhyChooseUsItem {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface LeadershipMember {
  id: string;
  name: string;
  title: string;
  photo: string | null;
  bio: string;
  phone?: string;
}

export interface ContactInfo {
  address: string;
  phone: string;
  emails: string[];
  hours: string;
  footerTagline: string;
  copyright: string;
}

export interface BrandingInfo {
  schoolName: string;
  schoolShortName: string;
  tagline: string;
  establishedYear: string;
  headerAddress: string;
  footerLocation: string;
}

export interface WebsiteContent {
  branding: BrandingInfo;
  hero: HeroSection;
  assets: WebsiteAssets;
  heroCaptions: string[];
  aboutTitle: string;
  aboutText: string;
  institutionsTitle: string;
  institutionsSubtitle: string;
  institutions: InstitutionStage[];
  leadershipTitle: string;
  leadershipSubtitle: string;
  leadership: LeadershipMember[];
  whyChooseUsTitle: string;
  whyChooseUsSubtitle: string;
  whyChooseUs: WhyChooseUsItem[];
  contactTitle: string;
  contactSubtitle: string;
  contact: ContactInfo;
}

// Local fallback shown until the real content loads from the server on mount —
// the server (api/content/website-content) owns the authoritative defaults.
const INITIAL_CONTENT: WebsiteContent = defaultWebsiteContent();

interface WebsiteContentContextType {
  content: WebsiteContent;
  updateBranding: (data: Partial<BrandingInfo>) => Promise<void>;
  updateAboutSection: (title: string, text: string) => Promise<void>;
  updateHeroCaption: (index: number, caption: string) => Promise<void>;
  updateHero: (hero: Partial<HeroSection>) => Promise<void>;
  updateLogo: (logo: string | null) => Promise<void>;
  updatePhoto: (index: number, url: string) => Promise<void>;
  deletePhoto: (index: number) => Promise<void>;
  updateInstitutionsSection: (title: string, subtitle: string) => Promise<void>;
  updateInstitution: (id: string, data: Partial<InstitutionStage>) => Promise<void>;
  updateLeadershipSection: (title: string, subtitle: string) => Promise<void>;
  updateLeadershipMember: (id: string, data: Partial<LeadershipMember>) => Promise<void>;
  addLeadershipMember: (data: { name: string; title: string; bio: string; phone?: string; photo?: string | null }) => Promise<void>;
  removeLeadershipMember: (id: string) => Promise<void>;
  updateWhyChooseUsSection: (title: string, subtitle: string) => Promise<void>;
  updateWhyChooseUsItem: (id: string, data: Partial<WhyChooseUsItem>) => Promise<void>;
  updateContactSection: (title: string, subtitle: string) => Promise<void>;
  updateContactInfo: (data: Partial<ContactInfo>) => Promise<void>;
  addHeroStat: (stat: { label: string; value: string }) => Promise<void>;
  updateHeroStat: (index: number, stat: { label: string; value: string }) => Promise<void>;
  deleteHeroStat: (index: number) => Promise<void>;
}

const WebsiteContentContext = createContext<WebsiteContentContextType | undefined>(undefined);

export function WebsiteContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<WebsiteContent>(INITIAL_CONTENT);

  useEffect(() => {
    fetch("/api/content/website-content", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data?.content) setContent(data.content);
      })
      .catch(() => {
        /* keep the local fallback content on network failure */
      });
  }, []);

  const applyAction = async (action: string, payload: unknown) => {
    const res = await fetch("/api/content/website-content", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, payload }),
    });
    const data = await res.json();
    if (data?.content) setContent(data.content);
  };

  const updateBranding = (data: Partial<BrandingInfo>) => applyAction("updateBranding", data);
  const updateAboutSection = (title: string, text: string) => applyAction("updateAboutSection", { title, text });
  const updateHeroCaption = (index: number, caption: string) => applyAction("updateHeroCaption", { index, caption });
  const updateHero = (hero: Partial<HeroSection>) => applyAction("updateHero", hero);
  const updateLogo = (logo: string | null) => applyAction("updateLogo", { logo });
  const updatePhoto = (index: number, url: string) => applyAction("updatePhoto", { index, url });
  const deletePhoto = (index: number) => applyAction("deletePhoto", { index });
  const updateInstitutionsSection = (title: string, subtitle: string) =>
    applyAction("updateInstitutionsSection", { title, subtitle });
  const updateInstitution = (id: string, data: Partial<InstitutionStage>) =>
    applyAction("updateInstitution", { id, data });
  const updateLeadershipSection = (title: string, subtitle: string) =>
    applyAction("updateLeadershipSection", { title, subtitle });
  const updateLeadershipMember = (id: string, data: Partial<LeadershipMember>) =>
    applyAction("updateLeadershipMember", { id, data });
  const addLeadershipMember = (data: { name: string; title: string; bio: string; phone?: string; photo?: string | null }) =>
    applyAction("addLeadershipMember", data);
  const removeLeadershipMember = (id: string) => applyAction("deleteLeadershipMember", { id });
  const updateWhyChooseUsSection = (title: string, subtitle: string) =>
    applyAction("updateWhyChooseUsSection", { title, subtitle });
  const updateWhyChooseUsItem = (id: string, data: Partial<WhyChooseUsItem>) =>
    applyAction("updateWhyChooseUsItem", { id, data });
  const updateContactSection = (title: string, subtitle: string) =>
    applyAction("updateContactSection", { title, subtitle });
  const updateContactInfo = (data: Partial<ContactInfo>) => applyAction("updateContactInfo", data);
  const addHeroStat = (stat: { label: string; value: string }) => applyAction("addHeroStat", stat);
  const updateHeroStat = (index: number, stat: { label: string; value: string }) => applyAction("updateHeroStat", { index, stat });
  const deleteHeroStat = (index: number) => applyAction("deleteHeroStat", { index });

  return (
    <WebsiteContentContext.Provider
      value={{
        content,
        updateBranding,
        updateAboutSection,
        updateHeroCaption,
        updateHero,
        updateLogo,
        updatePhoto,
        deletePhoto,
        updateInstitutionsSection,
        updateInstitution,
        updateLeadershipSection,
        updateLeadershipMember,
        addLeadershipMember,
        removeLeadershipMember,
        updateWhyChooseUsSection,
        updateWhyChooseUsItem,
        updateContactSection,
        updateContactInfo,
        addHeroStat,
        updateHeroStat,
        deleteHeroStat,
      }}
    >
      {children}
    </WebsiteContentContext.Provider>
  );
}

export function useWebsiteContent() {
  const context = useContext(WebsiteContentContext);
  if (!context) {
    throw new Error("useWebsiteContent must be used within WebsiteContentProvider");
  }
  return context;
}
