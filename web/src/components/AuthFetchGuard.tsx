"use client";
import { useEffect } from "react";
import { PORTALS } from "@/lib/clientAuth";

// If the server says "please log in" (the session expired or the password was changed elsewhere) on any portal page,
// send the user to that portal's login page instead of showing empty screens.
export function AuthFetchGuard() {
  useEffect(() => {
    const w = window as typeof window & { __authGuard?: boolean };
    if (w.__authGuard) return;
    w.__authGuard = true;
    const orig = window.fetch.bind(window);
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const res = await orig(...args);
      if (res.status === 401) {
        const url = typeof args[0] === "string" ? args[0] : args[0] instanceof Request ? args[0].url : String(args[0]);
        const isApi = url.startsWith("/api/") || url.includes(location.host + "/api/");
        const isLogin = /\/login($|\?)|\/admin-login|\/auth\/me/.test(url);
        if (isApi && !isLogin && !url.includes("/api/mobile/")) {
          const portal = PORTALS.find(p => location.pathname === p.prefix || location.pathname.startsWith(p.prefix + "/"));
          if (portal) {
            try { portal.keys.forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ }
            location.replace(portal.login);
          }
        }
      }
      return res;
    };
  }, []);
  return null;
}
