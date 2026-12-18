"use client";
import { useState, useEffect, startTransition } from "react";
import { useRouter } from "next/navigation";
import { verifyRole } from "@/lib/clientAuth";
import { DashboardShell, DashboardShellLoadingScreen } from "@/components/super-admin/DashboardShell";

interface StoredAccountant { name: string; username: string; role: "accountant"; staffDbId?: number; }

// ── Auth Guard ────────────────────────────────────────────────────────────────
export default function AdminPage() {
  const router = useRouter();
  const [ready, setReady]   = useState(false);
  const [user,  setUser]    = useState<StoredAccountant | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = localStorage.getItem("accountantUser");
    if (!raw) { startTransition(() => router.replace("/admin-login")); return; }
    try {
      const parsed = JSON.parse(raw) as StoredAccountant;
      if (!parsed?.name) { startTransition(() => router.replace("/admin-login")); return; }
      verifyRole("accountant").then(ok => {
        if (!ok) { try { localStorage.removeItem("accountantUser"); } catch { /* ignore */ } startTransition(() => router.replace("/admin-login")); return; }
        setUser(parsed);
        setReady(true);
      });
    } catch {
      startTransition(() => router.replace("/admin-login"));
    }
  }, [router]);

  if (!ready || !user) return <DashboardShellLoadingScreen label="Loading…" />;

  return <DashboardShell currentUser={{ name: user.name, role: "accountant", staffDbId: user.staffDbId }} logoutHref="/admin-login" />;
}
