import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";

// Push messages to the farmer/buyer app through Firebase Cloud Messaging (HTTP v1 API), without any SDK.
// The Firebase service-account key lives in secrets/firebase-service-account.json (or FCM_SERVICE_ACCOUNT_B64 / _FILE).
// If no key is found, nothing is sent and the app still shows the notifications in its own list.

export interface PushMessage { title: string; body: string; data?: Record<string, string> }

interface ServiceAccount { project_id: string; client_email: string; private_key: string }

let cachedAccount: ServiceAccount | null | undefined;
// The key is read from (in this order): FCM_SERVICE_ACCOUNT_B64 (base64 of the JSON, environment), the file named in
// FCM_SERVICE_ACCOUNT_FILE, or secrets/firebase-service-account.json in the app folder. FCM_DISABLED=1 turns push off
// (the tests use it so they can never send a real message).
function readKeyText(): string | null {
  if (process.env.FCM_DISABLED === "1") return null;
  const b64 = process.env.FCM_SERVICE_ACCOUNT_B64;
  if (b64) return Buffer.from(b64, "base64").toString("utf8");
  const file = process.env.FCM_SERVICE_ACCOUNT_FILE || path.join(process.cwd(), "secrets", "firebase-service-account.json");
  try { return fs.readFileSync(file, "utf8"); } catch { return null; }
}
function serviceAccount(): ServiceAccount | null {
  if (cachedAccount !== undefined) return cachedAccount;
  const raw = readKeyText();
  if (!raw) return (cachedAccount = null);
  try {
    const j = JSON.parse(raw);
    cachedAccount = j.project_id && j.client_email && j.private_key ? (j as ServiceAccount) : null;
  } catch { cachedAccount = null; }
  return cachedAccount ?? null;
}
export function pushConfigured() { return serviceAccount() !== null; }

const b64url = (v: string | Buffer) => Buffer.from(v).toString("base64url");
const TOKEN_URL = () => process.env.FCM_TOKEN_URL || "https://oauth2.googleapis.com/token";
const SEND_URL = (project: string) => (process.env.FCM_SEND_URL || "https://fcm.googleapis.com").replace(/\/$/, "") + `/v1/projects/${project}/messages:send`;

let access: { token: string; exp: number } | null = null;
async function accessToken(sa: ServiceAccount): Promise<string> {
  if (access && access.exp > Date.now() + 60_000) return access.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: TOKEN_URL(), iat: now, exp: now + 3600 }));
  const sig = crypto.createSign("RSA-SHA256").update(head + "." + body).sign(sa.private_key).toString("base64url");
  const res = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${body}.${sig}` }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error("Could not get a Firebase access token");
  access = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 };
  return access.token;
}

// Body of one FCM v1 request (exported so it can be tested)
export function buildFcmMessage(token: string, m: PushMessage) {
  return {
    message: {
      token,
      notification: { title: m.title, body: m.body },
      data: m.data ?? {},
      android: {
        priority: "HIGH",
        ttl: "86400s",                       // a phone that is off or offline still gets it within a day
        notification: {
          channel_id: "market_updates",
          icon: "ic_stat_notify",
          // Android 7.x has no channels: these make it pop up with sound and vibration there too
          notification_priority: "PRIORITY_HIGH",
          default_sound: true,
          default_vibrate_timings: true,
          visibility: "PUBLIC",
        },
      },
    },
  };
}

// Send one message to every phone of the given users. Never throws.
export async function sendPushToUsers(userIds: number[], m: PushMessage): Promise<void> {
  try {
    const sa = serviceAccount();
    if (!sa || userIds.length === 0) return;
    const db = getDb();
    const rows = db.prepare(`SELECT token FROM device_tokens WHERE user_id IN (${userIds.map(() => "?").join(",")})`).all(...userIds) as { token: string }[];
    if (rows.length === 0) return;
    const bearer = await accessToken(sa);
    await Promise.all(rows.map(async ({ token }) => {
      try {
        const res = await fetch(SEND_URL(sa.project_id), {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
          body: JSON.stringify(buildFcmMessage(token, m)),
        });
        if (res.ok) return;
        const e = await res.json().catch(() => ({}));
        const code = String(e?.error?.status || "");
        console.error("[push] Google refused a message:", res.status, code);
        if (res.status === 404 || code === "NOT_FOUND" || code === "UNREGISTERED" || code === "INVALID_ARGUMENT") db.prepare(`DELETE FROM device_tokens WHERE token=?`).run(token);
      } catch { /* one phone failing must not stop the others */ }
    }));
  } catch (e) {
    console.error("[push] failed:", (e as Error)?.message);
  }
}

/** Save a notification for each user (shown in the app's list) and push it. Chat messages pass save:false. */
export function notify(userIds: number[], m: PushMessage, save = true): void {
  if (!userIds.length) return;
  if (save) {
    const ins = getDb().prepare(`INSERT INTO notifications (user_id,title,body,data) VALUES (?,?,?,?)`);
    for (const id of userIds) ins.run(id, m.title, m.body, m.data ? JSON.stringify(m.data) : null);
  }
  void sendPushToUsers(userIds, m);
}
