"use client";
import { Calendar, MapPin, Clock, ChevronRight } from "lucide-react";
import { schoolDate } from "@/config/school.config";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import { useLightbox } from "@/components/shared/ImageLightbox";

const fmtDate = (d: string) => {
  try { return new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }); }
  catch { return d; }
};

/**
 * The next few upcoming events, shown on every role's home dashboard right after the welcome card. Renders nothing when none are coming up.
 * For parents the list from the server already holds only the events meant for their children's classes.
 */
export default function UpcomingEventsStrip({ onViewAll, max = 3 }: { onViewAll?: () => void; max?: number }) {
  const { events, loading } = useSchoolData();
  const lightbox = useLightbox();
  if (loading) return null;

  const today = schoolDate();
  const upcoming = events
    .filter(e => !e.isCompleted && e.eventDate >= today)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    .slice(0, max);
  if (upcoming.length === 0) return null;   // nothing coming up: no card at all
  const daysTo = (d: string) => Math.max(0, Math.round((new Date(d).getTime() - new Date(today).getTime()) / 86400000));

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-violet-100 p-4 md:p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-black text-gray-800 flex items-center gap-2"><Calendar className="w-5 h-5 text-violet-500" /> Upcoming Events</h3>
        {onViewAll && (
          <button type="button" onClick={onViewAll} className="text-xs font-semibold text-violet-600 hover:text-violet-800 flex items-center gap-0.5">
            View all <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {upcoming.map(ev => {
            const days = daysTo(ev.eventDate);
            return (
              <div key={ev.id} className="flex gap-3 items-center rounded-xl border border-gray-100 p-2.5 hover:border-violet-200 transition-colors">
                {ev.invitationImage ? (
                  // eslint-disable-next-line @next/next/no-img-element -- uploaded photo URL
                  <img src={ev.invitationImage} alt={ev.title} onClick={() => lightbox.open(ev.invitationImage!, ev.title)}
                    className="w-20 h-16 rounded-lg object-cover flex-shrink-0 cursor-zoom-in border border-gray-100" />
                ) : (
                  <div className="w-20 h-16 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                    <Calendar className="w-6 h-6 text-white/80" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-gray-800 text-sm truncate">{ev.title}</p>
                  <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5"><Clock className="w-3 h-3" />{fmtDate(ev.eventDate)}</p>
                  {ev.venue && <p className="text-xs text-gray-400 flex items-center gap-1 truncate"><MapPin className="w-3 h-3 flex-shrink-0" />{ev.venue}</p>}
                </div>
                <div className="text-center flex-shrink-0 px-1">
                  <p className="text-lg font-black text-violet-600 leading-none">{days}</p>
                  <p className="text-[10px] text-gray-500">{days === 0 ? "today" : days === 1 ? "day" : "days"}</p>
                </div>
              </div>
            );
          })}
      </div>
      {lightbox.viewer}
    </section>
  );
}
