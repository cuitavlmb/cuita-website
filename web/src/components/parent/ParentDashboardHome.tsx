"use client";
import { useState, useEffect } from "react";
import UpcomingEventsStrip from "@/components/shared/UpcomingEventsStrip";
import { schoolDate } from "@/config/school.config";
import { User, CheckCircle, XCircle, Clock } from "lucide-react";
import Image from "next/image";
import { useSchoolData } from "@/context/SuperAdminDataContext";

function getClassDisplay(classId: string) {
  if (classId === "BBS") return "BBS";
  if (classId === "LKG") return "LKG";
  if (classId === "UKG") return "UKG";
  return `Class ${classId}`;
}

const CAROUSEL_IMAGES = ["/images/hero-1.png", "/images/hero-2.png", "/images/hero-3.png"];

export function ParentDashboardHome({ onViewEvents }: { onViewEvents?: () => void } = {}) {
  const { students, routes, attendanceRecords, loading } = useSchoolData();
  const [carouselIndex, setCarouselIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % CAROUSEL_IMAGES.length);
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading your child&apos;s profile…</div>;
  }

  const student = students[0];
  if (!student) {
    return <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Student record not found.</div>;
  }

  const studentRoute = routes.find(r => r.id === student.transportRouteId);
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const todayISO = schoolDate();

  const todayRecord = attendanceRecords.find(r => r.date === todayISO && r.classId === student.class && r.section === student.section);
  const todayEntry = todayRecord?.entries.find(e => e.studentId === student.id);
  const todayStatus = todayEntry?.status as "Present" | "Absent" | undefined;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-teal-500 to-blue-600 rounded-2xl p-6 text-white">
        <h2 className="text-2xl font-black mb-2">Welcome Back!</h2>
        <p className="text-teal-100">Here&apos;s {student.name}&apos;s information at a glance</p>
        <p className="text-sm text-teal-200 mt-3">{today}</p>
      </div>

      {/* Upcoming events: only when there are some */}
      <UpcomingEventsStrip onViewAll={onViewEvents} />

      {/* Student Info Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h3 className="font-black text-gray-800 mb-4 flex items-center gap-2">
          <User className="w-5 h-5 text-teal-600" />
          Student Information
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <p className="text-xs text-gray-500">Name</p>
            <p className="font-semibold text-gray-800">{student.name}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Class / Section</p>
            <p className="font-semibold text-gray-800">{getClassDisplay(student.class)} - {student.section}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Class Teacher</p>
            <p className="font-semibold text-gray-800">{student.classTeacherName || ""}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Roll No</p>
            <p className="font-semibold text-gray-800">{student.rollNo}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Admission No</p>
            <p className="font-semibold text-gray-800">{student.admissionNumber}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">School</p>
            <p className="font-semibold text-gray-800">{student.school}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Date of Birth</p>
            <p className="font-semibold text-gray-800">{student.dob}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Hostel Student</p>
            <p className="font-semibold text-gray-800">
              {student.hasHostel ? (
                <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-bold">✓ Yes</span>
              ) : (
                <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-bold">✗ No</span>
              )}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Transport Mode</p>
            <p className="font-semibold text-gray-800">
              {student.hasTransport && studentRoute ? (
                <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-bold">
                  🚌 {studentRoute.routeNo}
                </span>
              ) : (
                <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-bold">
                  🚶 Self
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Today's Attendance */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h3 className="font-black text-gray-800 mb-4 flex items-center gap-2">
          <CheckCircle className="w-5 h-5 text-teal-600" />
          Today&apos;s Attendance
        </h3>
        <div className="flex items-center gap-4">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
            todayStatus === "Present" ? "bg-emerald-100" : todayStatus === "Absent" ? "bg-rose-100" : "bg-gray-100"
          }`}>
            {todayStatus === "Present" && <CheckCircle className="w-8 h-8 text-emerald-600" />}
            {todayStatus === "Absent" && <XCircle className="w-8 h-8 text-rose-600" />}
            {!todayStatus && <Clock className="w-8 h-8 text-gray-400" />}
          </div>
          <div>
            <p className={`text-2xl font-black ${
              todayStatus === "Present" ? "text-emerald-600" : todayStatus === "Absent" ? "text-rose-600" : "text-gray-500"
            }`}>{todayStatus || "Not marked yet"}</p>
            <p className="text-sm text-gray-500">{todayStatus ? "Marked by class teacher" : "Attendance for today hasn't been recorded yet"}</p>
          </div>
        </div>
      </div>

      {/* School Moments Carousel */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h3 className="font-black text-gray-800 mb-4">School Moments</h3>
        <div className="relative">
          <div className="aspect-video rounded-xl overflow-hidden bg-gray-100 relative">
            <Image
              src={CAROUSEL_IMAGES[carouselIndex]}
              alt="School moment"
              fill
              className="object-cover"
            />
          </div>
          <div className="flex justify-center gap-2 mt-4">
            {CAROUSEL_IMAGES.map((_, i) => (
              <button
                key={i}
                onClick={() => setCarouselIndex(i)}
                className={`h-2 rounded-full transition-all ${
                  i === carouselIndex ? "bg-teal-600 w-6" : "bg-gray-300 w-2"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}
