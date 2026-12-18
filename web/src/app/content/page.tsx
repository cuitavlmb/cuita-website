"use client";
import { useState, useEffect, startTransition } from "react";
import { useRouter } from "next/navigation";
import { verifyRole } from "@/lib/clientAuth";
import { ContentDashboardShell } from "@/components/content/ContentDashboardShell";

interface StoredContentUser {
  name: string;
  username: string;
}

export default function ContentPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<StoredContentUser | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = localStorage.getItem("contentUser");
    if (!raw) { startTransition(() => router.replace("/content-login")); return; }
    try {
      const parsed = JSON.parse(raw) as StoredContentUser;
      if (!parsed?.name) { startTransition(() => router.replace("/content-login")); return; }
      verifyRole("content").then(ok => {
        if (!ok) { try { localStorage.removeItem("contentUser"); } catch { /* ignore */ } startTransition(() => router.replace("/content-login")); return; }
        setUser(parsed);
        setReady(true);
      });
    } catch {
      startTransition(() => router.replace("/content-login"));
    }
  }, [router]);

  if (!ready || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <span className="w-8 h-8 border-4 border-violet-200 border-t-violet-600 rounded-full animate-spin" />
      </div>
    );
  }

  return <ContentDashboardShell contentName={user.name} />;
}
