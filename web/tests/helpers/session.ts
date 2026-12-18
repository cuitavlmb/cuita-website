import crypto from "node:crypto";

// Test logins. The test server is started with a known AUTH_SECRET (scripts/test-all.mjs), so tests can create the same
// signed login cookie the real login routes create. The real login pages and routes are tested separately (API-AUTH, E2E-LOGIN).
export type TestRole = "superadmin" | "accountant" | "teacher" | "parent" | "content";
export interface TestSession { role: TestRole; sub: string; name: string; teacherDbId?: number; teacherId?: string; staffDbId?: number; phone?: string }

const secret = () => process.env.AUTH_SECRET || "test-secret-for-the-test-server-only-0123456789";
const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");

// expires: a duration like "8h" / "12h", or an absolute time in epoch seconds (use a past value to build an expired token)
export async function mint(s: TestSession, iatMs = Date.now(), expires: string | number = "8h"): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof expires === "number" ? expires : nowSec + Number(String(expires).replace(/h$/, "")) * 3600;
  const head = b64(JSON.stringify({ alg: "HS256" }));
  const body = b64(JSON.stringify({ ...s, iatMs, iat: nowSec, exp }));
  const sig = crypto.createHmac("sha256", secret()).update(head + "." + body).digest("base64url");
  return head + "." + body + "." + sig;
}
export const cookieHeader = (token: string) => `sid=${token}`;

export const superAdminSession: TestSession = { role: "superadmin", sub: "superadmin", name: "Super Admin" };
// a fresh token every time: a username/password change ends all older super admin logins, so a cached one could be dead
export async function superAdminToken() { return mint(superAdminSession, Date.now(), "12h"); }

export const teacherSession = (t: { id: number; name: string; teacherId: string }): TestSession => ({ role: "teacher", sub: String(t.id), name: t.name, teacherDbId: t.id, teacherId: t.teacherId });
export const parentSession = (phone: string, name = "ZZ_TEST Father"): TestSession => ({ role: "parent", sub: phone, name, phone });
export const accountantSession = (staffDbId: number, name = "ZZ_TEST Accountant", username = "ZZACC"): TestSession => ({ role: "accountant", sub: username, name, staffDbId });
export const contentSession: TestSession = { role: "content", sub: "content", name: "Content Manager" };

// Playwright: put a login cookie into the browser context
export async function cookieFor(s: TestSession, base: string) {
  return { name: "sid", value: await mint(s), url: base };
}
