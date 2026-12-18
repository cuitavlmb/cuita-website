"use client";
import { useState, useEffect, startTransition } from "react";
import { useRouter } from "next/navigation";
import { verifyRole } from "@/lib/clientAuth";
import { TeacherDashboardShell, TeacherDashboardLoadingScreen } from "@/components/teacher/TeacherDashboardShell";

export interface StoredTeacher {
  name: string; username: string; teacherDbId: number;
  teacherId: string; subject: string; school: string;
}

export default function TeacherPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [user,  setUser]  = useState<StoredTeacher | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = localStorage.getItem("teacherUser");
    if (!raw) { startTransition(() => router.replace("/teacher-login")); return; }
    try {
      const parsed = JSON.parse(raw) as StoredTeacher;
      if (!parsed?.name || !parsed?.teacherDbId) { startTransition(() => router.replace("/teacher-login")); return; }
      verifyRole("teacher").then(ok => {
        if (!ok) { try { localStorage.removeItem("teacherUser"); } catch { /* ignore */ } startTransition(() => router.replace("/teacher-login")); return; }
        setUser(parsed);
        setReady(true);
      });
    } catch {
      startTransition(() => router.replace("/teacher-login"));
    }
  }, [router]);

  if (!ready || !user) return <TeacherDashboardLoadingScreen label="Loading…" />;

  return <TeacherDashboardShell currentTeacher={user} logoutHref="/teacher-login" />;
}
