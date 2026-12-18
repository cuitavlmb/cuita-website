import { NextRequest, NextResponse } from "next/server";
import { tokenFor, verifyToken, isRevoked } from "@/lib/auth";
import { decide } from "@/lib/policy";

// Front door for the whole backend: no /api request reaches a route without passing this check.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const method = req.method;

  // The parent mobile app authenticates with its own bearer tokens inside each /api/mobile route.
  if (pathname.startsWith("/api/mobile/")) return NextResponse.next();

  // Other websites cannot make a logged-in browser call us (CSRF): writes must come from our own origin.
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const origin = req.headers.get("origin");
    if (origin) {
      let sameHost = false;
      try { sameHost = new URL(origin).host === (req.headers.get("host") || req.nextUrl.host); } catch { /* bad origin */ }
      if (!sameHost) return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
    }
  }

  // Oversized bodies are refused before any route reads them (uploads get a larger limit).
  const len = Number(req.headers.get("content-length") || 0);
  const isUpload = pathname === "/api/content/upload" || pathname === "/api/teacher/homework/photo" || pathname.startsWith("/api/people/photo/");
  // videos / voice notes / gallery files: up to 60 MB (MEDIA_LIMITS); the route itself refuses anything over its own limit
  // with a clear message, so this only stops bodies far beyond any allowed file
  const isMedia = pathname === "/api/media/upload";
  if (len > (isMedia ? 70 * 1024 * 1024 : isUpload ? 8 * 1024 * 1024 : 2 * 1024 * 1024)) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }

  let role = null as import("@/lib/auth").Role | null;
  const token = tokenFor(req);
  const verdict0 = decide(null, method, pathname);
  if (verdict0 === "public") return NextResponse.next();
  const session = await verifyToken(token);
  if (session && !(await isRevoked(session))) role = session.role;

  const verdict = decide(role, method, pathname);
  if (verdict === "allow" || verdict === "public") return NextResponse.next();
  if (verdict === "unauthenticated") return NextResponse.json({ error: "Please log in." }, { status: 401 });
  return NextResponse.json({ error: "You are not allowed to do this." }, { status: 403 });
}

export const config = { matcher: "/api/:path*" };
