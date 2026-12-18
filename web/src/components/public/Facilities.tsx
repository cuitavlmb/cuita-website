"use client";

import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { WHY_CHOOSE_US_ICONS } from "@/lib/whyChooseUsIcons";

const COLORS = [
  "bg-blue-100 text-blue-600",
  "bg-purple-100 text-purple-600",
  "bg-orange-100 text-orange-600",
  "bg-green-100 text-green-800",
];

export function Facilities() {
  const { content } = useWebsiteContent();

  return (
    <section id="facilities" className="py-16 md:py-20 bg-white">
      <div className="w-full px-4 sm:px-6 md:px-10 lg:px-14">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-800 mb-4">{content.whyChooseUsTitle}</h2>
          <div className="w-20 h-1 bg-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 max-w-2xl mx-auto">
            {content.whyChooseUsSubtitle}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-6 md:gap-8">
          {content.whyChooseUs.map((facility, index) => {
            const Icon = WHY_CHOOSE_US_ICONS[facility.icon] ?? WHY_CHOOSE_US_ICONS.BookOpen;
            const color = COLORS[index % COLORS.length];
            return (
              <div
                key={facility.id}
                className="bg-white border-2 border-gray-100 p-8 rounded-xl hover:shadow-xl hover:border-blue-200 transition-all"
              >
                <div className={`w-16 h-16 ${color} rounded-full flex items-center justify-center mb-4`}>
                  <Icon className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-gray-800 mb-3">{facility.title}</h3>
                <p className="text-gray-600 leading-relaxed">{facility.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
