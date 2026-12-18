// Browser side of the login: the server holds the real session (httpOnly cookie); localStorage only keeps display details.

export type PortalRole = "superadmin" | "accountant" | "teacher" | "parent" | "content";

// Ask the server whether this browser is really logged in as the given role.
export async function verifyRole(role: PortalRole): Promise<boolean> {
  try {
    const r = await fetch("/api/auth/me", { cache: "no-store" });
    if (!r.ok) return false;
    const d = await r.json();
    return d.role === role;
  } catch { return false; }
}

// The server's view of this browser's login (role + current name), or null when not logged in.
export async function fetchSession(): Promise<{ role: PortalRole; name: string } | null> {
  try {
    const r = await fetch("/api/auth/me", { cache: "no-store" });
    if (!r.ok) return null;
    const d = await r.json();
    return { role: d.role, name: d.name };
  } catch { return null; }
}

export async function serverLogout(): Promise<void> {
  try { await fetch("/api/auth/logout", { method: "POST" }); } catch { /* offline: cookie expires on its own */ }
}

// Which login page and which saved keys belong to the portal the user is on.
export const PORTALS: { prefix: string; login: string; keys: string[] }[] = [
  { prefix: "/super-admin", login: "/super-admin-login", keys: ["superAdminLoggedIn"] },
  { prefix: "/admin", login: "/admin-login", keys: ["accountantUser"] },
  { prefix: "/teacher", login: "/teacher-login", keys: ["teacherUser"] },
  { prefix: "/parent", login: "/parent-login", keys: ["parentUser", "parentLoginPending"] },
  { prefix: "/content", login: "/content-login", keys: ["contentUser"] },
];
