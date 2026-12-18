"use client";
import { BookOpen, Phone, Mail, MapPin, Calendar, Award, Briefcase, Users } from "lucide-react";
import UpcomingEventsStrip from "@/components/shared/UpcomingEventsStrip";
import { useSchoolData } from "@/context/SuperAdminDataContext";
import PersonAvatar from "@/components/shared/PersonAvatar";

function InfoCard({ icon: Icon, label, value, color }: { icon: React.ElementType; label: string; value: React.ReactNode; color: string }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex items-start gap-3">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-gray-400 font-semibold uppercase tracking-wide">{label}</p>
        <p className="text-sm font-bold text-gray-800 truncate">{value || "—"}</p>
      </div>
    </div>
  );
}

export function TeacherDashboardOverview({ onViewEvents }: { onViewEvents?: () => void } = {}) {
  const { currentUser, teachers, students, assignedClasses, loading } = useSchoolData();

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading your profile…</div>;
  }

  const teacherProfile = teachers.find(t => t.id === currentUser.teacherDbId) || null;

  return (
    <div className="space-y-6">
      {/* Welcome banner */}
      <div className="bg-gradient-to-r from-teal-600 to-cyan-700 rounded-2xl shadow-lg p-6 flex items-center gap-5 text-white">
        <PersonAvatar personId={teacherProfile?.teacherId} name={currentUser.name} size="md" className="ring-2 ring-white/30" />
        <div className="min-w-0">
          <p className="text-xl font-black truncate">Welcome, {currentUser.name}</p>
          <p className="text-teal-100 text-sm">{teacherProfile?.subject} Teacher &middot; {teacherProfile?.school}</p>
          <p className="text-teal-200 text-xs mt-1">Employee ID: {teacherProfile?.teacherId}</p>
        </div>
      </div>

      {/* Upcoming events: only when there are some */}
      <UpcomingEventsStrip onViewAll={onViewEvents} />

      {/* Academic info */}
      <div>
        <h3 className="text-sm font-black text-gray-700 mb-3 uppercase tracking-wide">Academic Info</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <InfoCard icon={BookOpen} label="Subject" value={teacherProfile?.subject} color="bg-teal-100 text-teal-700" />
          <InfoCard icon={Award} label="Qualification" value={teacherProfile?.qualification} color="bg-indigo-100 text-indigo-700" />
          <InfoCard icon={Briefcase} label="Experience" value={teacherProfile ? `${teacherProfile.experience} years` : undefined} color="bg-amber-100 text-amber-700" />
          <InfoCard icon={Calendar} label="Joining Date" value={teacherProfile?.joiningDate} color="bg-rose-100 text-rose-700" />
        </div>
      </div>

      {/* Contact info */}
      <div>
        <h3 className="text-sm font-black text-gray-700 mb-3 uppercase tracking-wide">Contact</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <InfoCard icon={Phone} label="Phone" value={teacherProfile?.phone} color="bg-emerald-100 text-emerald-700" />
          <InfoCard icon={Mail} label="Email" value={teacherProfile?.email} color="bg-blue-100 text-blue-700" />
          <InfoCard icon={MapPin} label="Address" value={teacherProfile?.address} color="bg-violet-100 text-violet-700" />
        </div>
      </div>

      {/* Classes assigned */}
      <div>
        <h3 className="text-sm font-black text-gray-700 mb-3 uppercase tracking-wide">Classes Assigned</h3>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          {assignedClasses.length === 0 ? (
            <p className="text-sm text-gray-400">No classes assigned yet. Contact your Super Admin.</p>
          ) : (
            <div className="flex flex-wrap gap-2 mb-4">
              {assignedClasses.map(c => (
                <span key={c} className="px-3 py-1.5 bg-teal-50 text-teal-700 border border-teal-200 rounded-lg text-sm font-semibold">
                  Class {c}
                </span>
              ))}
            </div>
          )}
          {teacherProfile && teacherProfile.classTeacherFor.length > 0 && (
            <div className="pt-3 border-t border-gray-100">
              <p className="text-xs font-semibold text-gray-500 mb-2">Class Teacher For:</p>
              <div className="flex flex-wrap gap-2">
                {teacherProfile.classTeacherFor.map((ct, i) => (
                  <span key={i} className="px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-sm font-semibold">
                    Class {ct.classId} - {ct.section}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-gray-100 text-sm text-gray-500">
            <Users className="w-4 h-4" />
            <span>{students.length} student{students.length === 1 ? "" : "s"} across your assigned classes</span>
          </div>
        </div>
      </div>
    </div>
  );
}
