"use client";
import { Image as ImageIcon, PartyPopper, Trophy, Music, GraduationCap, Sun, Calendar } from "lucide-react";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { VideoButton } from "@/components/shared/MediaKit";
import { useLightbox } from "@/components/shared/ImageLightbox";

const TYPE_STYLE: Record<string, { icon: React.ElementType; gradient: string }> = {
  Festival: { icon: PartyPopper, gradient: "from-amber-400 to-orange-500" },
  Sports:   { icon: Trophy,      gradient: "from-blue-400 to-cyan-500" },
  Cultural: { icon: Music,       gradient: "from-fuchsia-400 to-purple-500" },
  Academic: { icon: GraduationCap, gradient: "from-teal-400 to-emerald-500" },
  Holiday:  { icon: Sun,         gradient: "from-rose-400 to-pink-500" },
};
const DEFAULT_STYLE = { icon: Calendar, gradient: "from-gray-400 to-gray-500" };

export function ParentEventsGallery() {
  const { events, loading } = useSchoolData();
  const lightbox = useLightbox();

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading events…</div>;
  }

  const sorted = [...events].sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h3 className="font-black text-gray-800 mb-1 flex items-center gap-2">
          <ImageIcon className="w-5 h-5 text-rose-600" />
          School Events &amp; Gallery
        </h3>
        <p className="text-gray-500 text-sm mb-4">Photos and information about school events</p>

        {sorted.length === 0 ? (
          <div className="text-center py-12 text-gray-400 text-sm">No events posted yet — check back soon.</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {sorted.map((event) => {
              const style = TYPE_STYLE[event.eventType] || DEFAULT_STYLE;
              const Icon = style.icon;
              return (
                <div key={event.id} className="aspect-video rounded-xl overflow-hidden border border-gray-200 shadow-sm hover:shadow-md transition-shadow relative group">
                  {event.invitationImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- invitationImage may be any external URL, not a known next/image domain
                    <img src={event.invitationImage} alt={event.title} onClick={() => lightbox.open(event.invitationImage!, event.title)} className="w-full h-full object-cover cursor-zoom-in" />
                  ) : (
                    <div className={`w-full h-full bg-gradient-to-br ${style.gradient} flex items-center justify-center`}>
                      <Icon className="w-10 h-10 text-white/80" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2.5">
                    <p className="text-white text-xs font-bold truncate">{event.title}</p>
                    <p className="text-white/70 text-[10px]">{event.eventDate}{event.venue ? ` · ${event.venue}` : ""}</p>
                  </div>
                  {event.isCompleted && (
                    <span className="absolute top-2 right-2 bg-white/90 text-gray-700 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                      Completed
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {sorted.some(e => e.video) && (
          <div className="mt-6">
            <h3 className="font-black text-gray-800 mb-3">Event Videos</h3>
            <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
              {sorted.filter(e => e.video).map(e => (
                <div key={e.id} className="flex items-center gap-3 px-3 py-2"><p className="flex-1 min-w-0 text-sm font-bold text-gray-700 truncate">{e.title} <span className="text-xs font-normal text-gray-400">· {e.eventDate}</span></p><VideoButton media={e.video!} /></div>
              ))}
            </div>
          </div>
        )}
      </div>
      {lightbox.viewer}
    </div>
  );
}
