"use client";

import { useWebsiteContent } from "@/context/WebsiteContentContext";

export function Stats() {
  const { content } = useWebsiteContent();
  const stats = content.hero.stats;

  return (
    <section className="bg-[#0f2044] py-12 md:py-14 border-t-4 border-teal-500">
      <div className="w-full px-4 sm:px-6 md:px-10 lg:px-14">
        <div className="flex flex-wrap justify-center gap-x-16 sm:gap-x-24 md:gap-x-40 lg:gap-x-56 gap-y-8">
          {stats.map((stat, i) => (
            <div key={i} className="text-center min-w-[7rem]">
              <div className="text-4xl md:text-5xl font-black text-teal-400 mb-1">
                {stat.value}
              </div>
              <div className="text-blue-200 text-sm md:text-base font-medium">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
