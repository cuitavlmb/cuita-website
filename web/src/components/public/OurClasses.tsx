"use client";

import {
  Baby, Users, Award, GraduationCap, Trophy,
} from "lucide-react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";

// Icon/color styling stays keyed by institution id — these are fixed visual
// choices per stage, not something a Lucide component can be stored as DB data for.
const STYLE_BY_ID: Record<string, { icon: React.ElementType; color: string; border: string }> = {
  "pre-nursery":     { icon: Baby,           color: "bg-pink-100 text-pink-800",     border: "border-pink-200" },
  "primary":         { icon: Users,          color: "bg-green-100 text-green-800",   border: "border-green-200" },
  "kindergarten":    { icon: GraduationCap,  color: "bg-amber-100 text-amber-800",   border: "border-amber-200" },
  "navodaya":        { icon: Trophy,         color: "bg-purple-100 text-purple-600", border: "border-purple-200" },
};
const DEFAULT_STYLE = { icon: Award, color: "bg-gray-100 text-gray-600", border: "border-gray-200" };

export function OurClasses() {
  const { content } = useWebsiteContent();

  return (
    <section id="institutions" className="py-16 md:py-20 bg-gray-50">
      <div className="w-full px-4 sm:px-6 md:px-10 lg:px-14">
        <div className="text-center mb-12">
          <p className="text-blue-600 font-semibold text-sm uppercase tracking-widest mb-2">
            {content.hero.title}
          </p>
          <h2 className="text-3xl md:text-4xl font-bold text-gray-800 mb-4">
            {content.institutionsTitle}
          </h2>
          <div className="w-20 h-1 bg-blue-600 mx-auto mb-4" />
          <p className="text-gray-500 max-w-2xl mx-auto">
            {content.institutionsSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
          {content.institutions.map((inst) => {
            const style = STYLE_BY_ID[inst.id] ?? DEFAULT_STYLE;
            const Icon = style.icon;
            return (
              <div
                key={inst.id}
                className={`bg-white p-6 rounded-2xl shadow-sm border ${style.border} hover:shadow-lg hover:-translate-y-1 transition-all group`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className={`w-14 h-14 ${style.color} rounded-2xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform`}>
                    <Icon className="w-7 h-7" />
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${style.color}`}>
                    {inst.ageRange}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-gray-800 mb-2">{inst.title}</h3>
                <p className="text-gray-500 text-sm leading-relaxed">{inst.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
