import { BASE } from "./env";
import { superAdminToken, cookieHeader, mint, teacherSession, parentSession } from "./session";
import { one } from "./db";

export interface ApiResult<T = any> { status: number; ok: boolean; json: T; text: string; headers: Headers }

// Thin fetch wrapper: JSON in, JSON out (falls back to text), never throws on HTTP errors.
// Every request is made as the logged-in super admin unless the caller passes its own cookie / Authorization header,
// or { "x-test-as": "anon" } for a request with no login at all (security tests).
// The teacher and parent routes take the caller from the login cookie. For tests that name the person in the request
// (teacherId=.. / phone=.. / studentId=..), the helper logs in as that person - the same thing their own browser would do.
async function identityFor(path: string, body: unknown): Promise<string | null> {
  const q = new URLSearchParams(path.split("?")[1] || "");
  const b = (body && typeof body === "object" ? body : {}) as Record<string, any>;
  if (path.startsWith("/api/teacher/") && !path.startsWith("/api/teacher/login")) {
    const id = Number(q.get("teacherId") ?? b.teacherId);
    if (id) return mint(teacherSession({ id, name: one<{ name: string }>("SELECT name FROM teachers WHERE id = ?", id)?.name ?? "Teacher", teacherId: one<{ t: string }>("SELECT teacher_id t FROM teachers WHERE id = ?", id)?.t ?? "" }));
  }
  if (path.startsWith("/api/parent/") && !path.startsWith("/api/parent/login")) {
    let phone = q.get("phone") ?? b.parentPhone ?? b.phone;
    if (!phone) {
      const sid = q.get("studentId") ?? b.studentId;
      if (sid) phone = one<{ p: string }>("SELECT father_phone p FROM students WHERE id = ?", Number(sid))?.p;
    }
    if (phone) return mint(parentSession(String(phone)));
  }
  return null;
}
async function withLogin(headers: Record<string, string>, path = "", body?: unknown): Promise<Record<string, string>> {
  const h = { ...headers };
  const as = h["x-test-as"]; delete h["x-test-as"];
  const own = Object.keys(h).some(k => k.toLowerCase() === "cookie" || k.toLowerCase() === "authorization");
  if (as !== "anon" && !own) h.cookie = cookieHeader((await identityFor(path, body)) ?? (await superAdminToken()));
  return h;
}
export const anon = { "x-test-as": "anon" } as Record<string, string>;
export const withCookie = (token: string) => ({ cookie: cookieHeader(token) });

export async function api<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<ApiResult<T>> {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(await withLogin(headers, path, body)) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, ok: res.ok, json, text, headers: res.headers };
}

export const get = <T = any>(path: string, headers?: Record<string, string>) => api<T>("GET", path, undefined, headers);
export const post = <T = any>(path: string, body?: unknown, headers?: Record<string, string>) => api<T>("POST", path, body ?? {}, headers);
export const put = <T = any>(path: string, body?: unknown, headers?: Record<string, string>) => api<T>("PUT", path, body ?? {}, headers);
export const patch = <T = any>(path: string, body?: unknown, headers?: Record<string, string>) => api<T>("PATCH", path, body ?? {}, headers);
export const del = <T = any>(path: string, body?: unknown, headers?: Record<string, string>) => api<T>("DELETE", path, body, headers);

// Multipart upload (photos, CMS images)
export async function upload(path: string, filename: string, bytes: Uint8Array, mime: string, field = "file", headers: Record<string, string> = {}): Promise<ApiResult> {
  const form = new FormData();
  form.append(field, new Blob([bytes as BlobPart], { type: mime }), filename);
  const res = await fetch(BASE + path, { method: "POST", body: form, headers: await withLogin(headers, path) });
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, ok: res.ok, json, text, headers: res.headers };
}

// Bearer-token request (mobile API)
export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

export async function serverIsUp(): Promise<boolean> {
  try { const r = await fetch(BASE + "/", { signal: AbortSignal.timeout(5000) }); return r.status < 500; } catch { return false; }
}

// The login cookie a login response sets, ready to pass as headers of the next request: post(url, body, cookieOf(login))
export const cookieOf = (r: ApiResult): Record<string, string> => ({ cookie: (r.headers.get("set-cookie") || "").split(";")[0] });
