"use client";
import { useState, useEffect, startTransition } from "react";
import { useRouter } from "next/navigation";
import { fetchSession } from "@/lib/clientAuth";
import { DashboardShell, DashboardShellLoadingScreen } from "@/components/super-admin/DashboardShell";

// ── Auth Guard ────────────────────────────────────────────────────────────────
export default function SuperAdminPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("Super Admin");   // "Super Admin" until the super admin changes the username

  useEffect(() => {
    const loggedIn = typeof window !== "undefined" && localStorage.getItem("superAdminLoggedIn") === "true";
    if (!loggedIn) { startTransition(() => router.replace("/super-admin-login")); return; }
    fetchSession().then(me => {
      if (!me || me.role !== "superadmin") { try { localStorage.removeItem("superAdminLoggedIn"); } catch { /* ignore */ } startTransition(() => router.replace("/super-admin-login")); return; }
      setName(me.name || "Super Admin");
      setReady(true);
    });
  }, [router]);

  if (!ready) return <DashboardShellLoadingScreen label="Loading Super Admin…" />;

  return <DashboardShell currentUser={{ name, role: "super_admin" }} logoutHref="/super-admin-login" onRenamed={setName} />;
}
