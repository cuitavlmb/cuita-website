"use client";

import { useWebsiteContent } from "@/context/WebsiteContentContext";

export function AboutSchool() {
  const { content } = useWebsiteContent();

  return (
    <section id="about" className="py-16 md:py-20 bg-white">
      <div className="w-full px-4 sm:px-6 md:px-10 lg:px-14">
        <div className="text-center mb-8">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-800 mb-4">{content.aboutTitle}</h2>
          <div className="w-20 h-1 bg-blue-600 mx-auto"></div>
        </div>
        <p className="text-base md:text-lg text-gray-700 leading-relaxed text-center max-w-4xl mx-auto">
          {content.aboutText}
        </p>
      </div>
    </section>
  );
}
