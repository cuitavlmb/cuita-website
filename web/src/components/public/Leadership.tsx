"use client";

import PersonAvatar from "@/components/shared/PersonAvatar";
import { Phone } from "lucide-react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";

export function Leadership() {
  const { content } = useWebsiteContent();

  return (
    <section id="leadership" className="py-16 md:py-20 bg-white">
      <div className="w-full px-4 sm:px-6 md:px-10 lg:px-14">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-800 mb-4">
            {content.leadershipTitle}
          </h2>
          <div className="w-20 h-1 bg-blue-600 mx-auto mb-4" />
          <p className="text-gray-500 max-w-2xl mx-auto">
            {content.leadershipSubtitle}
          </p>
        </div>

        <div
          className="grid gap-6 max-w-6xl mx-auto justify-center"
          style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 270px))" }}
        >
          {content.leadership.map((member) => (
            <div
              key={member.id}
              className="bg-gray-50 rounded-2xl shadow-sm border border-gray-100 overflow-hidden text-center hover:shadow-lg transition-all"
            >
              <div className="p-3 pb-0">
                <div className="w-full aspect-[4/4.4] rounded-xl bg-blue-100 flex items-center justify-center overflow-hidden">
                  <PersonAvatar fill src={member.photo || null} name={member.name} className="text-7xl" />
                </div>
              </div>
              <div className="p-6 pt-4">
                <h3 className="text-lg font-bold text-gray-800">{member.name}</h3>
                <p className="text-sm font-semibold text-blue-600 mb-2">{member.title}</p>
                <p className="text-gray-500 text-sm leading-relaxed">{member.bio}</p>
                {member.phone && (
                  <a
                    href={`tel:${member.phone.replace(/\s+/g, "")}`}
                    className="mt-3 inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {member.phone}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
