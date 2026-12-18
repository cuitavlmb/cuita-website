"use client";
import { useState, useEffect, startTransition } from "react";
import { useRouter } from "next/navigation";
import { verifyRole } from "@/lib/clientAuth";
import { ParentDashboardShell, ParentDashboardLoadingScreen } from "@/components/parent/ParentDashboardShell";

export interface StoredParent {
  name: string; phone: string;
  childId: number; childName: string; childClass: string; childSection: string;
  siblingCount?: number;
}

export default function ParentPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [user,  setUser]  = useState<StoredParent | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = localStorage.getItem("parentUser");
    if (!raw) { startTransition(() => router.replace("/parent-login")); return; }
    try {
      const parsed = JSON.parse(raw) as StoredParent;
      if (!parsed?.name || !parsed?.childId) { startTransition(() => router.replace("/parent-login")); return; }
      verifyRole("parent").then(ok => {
        if (!ok) { try { localStorage.removeItem("parentUser"); } catch { /* ignore */ } startTransition(() => router.replace("/parent-login")); return; }
        setUser(parsed);
        setReady(true);
      });
    } catch {
      startTransition(() => router.replace("/parent-login"));
    }
  }, [router]);

  if (!ready || !user) return <ParentDashboardLoadingScreen label="Loading…" />;

  return <ParentDashboardShell currentParent={user} logoutHref="/parent-login" />;
}
