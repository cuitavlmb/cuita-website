// End-to-end API test: builds the app into .next-test, starts it on a fresh database in a temp folder with a fake
// Agmarknet server, and walks through the farmer, buyer and admin flows.
//   npm run test:api            (build + test)
//   npm run test:api -- --skip-build
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const PORT = 3105, MOCK = 3199, BASE = `http://127.0.0.1:${PORT}`;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "farm-test-"));
const env = { ...process.env, DATA_DIR: dataDir, NEXT_DIST_DIR: ".next-test", SCHEDULER_DISABLED: "1", FCM_DISABLED: "1",
  DATA_GOV_API_KEY: "test-key", AGMARK_URL: `http://127.0.0.1:${MOCK}/resource`, AGMARK_HIST_URL: `http://127.0.0.1:${MOCK}/hist`, LOGIN_MAX_FAILS: "50", GOOGLE_CLIENT_IDS: "test-client.apps.googleusercontent.com" };

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log("  ✓", name); }
  else { failed++; console.log("  ✗", name, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ""); }
}

// --- fake data.gov.in ---
const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const [y, m, d] = today.split("-");
const ddmmyyyy = `${d}/${m}/${y}`;
const records = [
  { state: "Karnataka", district: "Mysore", market: "Mysore (Bandipalya)", commodity: "Tomato", variety: "Local", arrival_date: ddmmyyyy, min_price: "1000", max_price: "1600", modal_price: "1400" },
  { state: "Karnataka", district: "Kolar", market: "Kolar", commodity: "Tomato", variety: "Hybrid", arrival_date: ddmmyyyy, min_price: "800", max_price: "1500", modal_price: "1200" },
  { state: "Karnataka", district: "Belgaum", market: "Belgaum", commodity: "Onion", variety: "Red", arrival_date: ddmmyyyy, min_price: "2000", max_price: "2600", modal_price: "2400" },
  { state: "Karnataka", district: "Mysore", market: "Mysore (Bandipalya)", commodity: "Unknown Thing", variety: "x", arrival_date: ddmmyyyy, min_price: "1", max_price: "2", modal_price: "1" },
];
// variety-wise dataset: asked per date, capitalised field names (as the real one)
const yd = new Date(Date.now() + 5.5 * 3600e3 - 864e5).toISOString().slice(0, 10);
const yesterday = `${yd.slice(8, 10)}/${yd.slice(5, 7)}/${yd.slice(0, 4)}`;
const H = (Commodity, District, Market, Variety, Min_Price, Max_Price, Modal_Price, Arrival_Date = ddmmyyyy) =>
  ({ State: "Karnataka", District, Market, Commodity, Variety, Grade: "FAQ", Arrival_Date, Min_Price, Max_Price, Modal_Price });
const hist = {
  [ddmmyyyy]: [
    H("Tomato", "Mysore", "Mysore (Bandipalya)", "Local", 1000, 1600, 1400),
    H("Tomato", "Kolar", "Kolar", "Hybrid", 800, 1500, 1200),
    H("Onion", "Belgaum", "Belgaum", "Red", 2000, 2600, 2400),
    H("Red gram/Arhar/Tur(whole)", "Koppal", "Kustagi APMC", "Red", 9000, 9500, 9208),
    H("Cow", "Mandya", "Mandya APMC", "Local", 40000, 60000, 50000),
    H("Unknown Thing", "Mysore", "Mysore (Bandipalya)", "x", 1, 2, 1),
  ],
  [yesterday]: [H("Tomato", "Mysore", "Mysore (Bandipalya)", "Local", 1100, 1700, 1500, yesterday)],
};
const mock = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  res.setHeader("content-type", "application/json");
  if (u.searchParams.get("api-key") !== "test-key") { res.statusCode = 403; return res.end("{}"); }
  if (u.pathname === "/hist") {
    const day = u.searchParams.get("filters[State]") === "Karnataka" ? hist[u.searchParams.get("filters[Arrival_Date]")] ?? [] : [];
    return res.end(JSON.stringify({ total: day.length, records: u.searchParams.get("offset") === "0" ? day : [] }));
  }
  const ok = u.searchParams.get("filters[state.keyword]") === "Karnataka";
  res.end(JSON.stringify(ok && u.searchParams.get("offset") === "0" ? { total: records.length, records } : { total: 0, records: [] }));
}).listen(MOCK);

// --- helpers ---
async function call(method, p, { token, json, cookie, form } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (cookie) headers.cookie = cookie;
  let body;
  if (json !== undefined) { headers["content-type"] = "application/json"; body = JSON.stringify(json); }
  if (form) body = form;
  const res = await fetch(BASE + p, { method, headers, body });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const mp4 = () => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypmp42"), Buffer.alloc(200, 1)]);
async function upload(token, buf, name = "a.jpg", asAudio = false) {
  const fd = new FormData();
  fd.append("file", new Blob([buf]), name);
  return call("POST", "/api/uploads" + (asAudio ? "?as=audio" : ""), { token, form: fd });
}
// what Android's MediaRecorder writes for an AAC voice note: an MP4 container with brand "isom"
const androidVoice = () => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(120, 3)]);

async function waitUp() {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/meta"); if (r.ok) return; } catch { } await new Promise(r => setTimeout(r, 500)); }
  throw new Error("server did not start");
}

async function main() {
  if (!process.argv.includes("--skip-build")) {
    console.log("Building…");
    execSync("npx next build --webpack", { cwd: root, env, stdio: "inherit" });
  }
  // An old database: messages table from before location messages existed (the server must rebuild it).
  execSync(`node -e "const D=require('better-sqlite3');const d=new D(process.argv[1]);d.exec(\\"CREATE TABLE messages (id INTEGER PRIMARY KEY, chat_id INTEGER NOT NULL, sender_id INTEGER NOT NULL, type TEXT NOT NULL CHECK (type IN ('text','image','audio')), text TEXT, upload_id INTEGER, read_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)\\")" "${path.join(dataDir, "farm.db")}"`, { cwd: root, stdio: "pipe" });
  execSync(`node scripts/make-admin.mjs admin admin-pass-123`, { cwd: root, env, stdio: "pipe" });
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], { cwd: root, env, stdio: "pipe", shell: true });
  let log = ""; server.stdout.on("data", d => (log += d)); server.stderr.on("data", d => (log += d));
  try {
    await waitUp();
    await run();
  } catch (e) { failed++; console.error("CRASH", e); console.log(log.slice(-3000)); }
  finally {
    if (process.platform === "win32") { try { execSync(`taskkill /pid ${server.pid} /T /F`, { stdio: "ignore" }); } catch { } } else server.kill();
    mock.close();
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { }
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

async function run() {
  console.log("Accounts");
  const meta = await call("GET", "/api/meta");
  check("meta lists 31 districts", meta.data.districts?.length === 31, meta.data);
  const su = (role, name, phone, district, extra = {}) => call("POST", "/api/auth/signup", { json: { role, name, phone, password: "1234", district, village: "V-" + name, ...extra } });
  const f1 = await su("farmer", "Ramesh", "9876500001", "mysuru");
  check("farmer signup 201", f1.status === 201 && f1.data.token, f1.data);
  const f2 = await su("farmer", "Lakshmi", "9876500002", "Mandya");
  const b1 = await su("buyer", "Suresh", "+91 98765 00003", "mysuru");
  const b2 = await su("buyer", "Kavya", "9876500004", "belagavi");
  check("buyer signup accepts +91 and spaces", b1.status === 201 && b1.data.user.phone === "9876500003", b1.data);
  check("duplicate phone 409", (await su("buyer", "X", "9876500001", "mysuru")).status === 409);
  check("bad phone 400", (await su("buyer", "X", "12345", "mysuru")).status === 400);
  check("missing district 400", (await su("buyer", "X", "9876500009", "")).status === 400);
  const F1 = f1.data.token, F2 = f2.data.token, B1 = b1.data.token, B2 = b2.data.token;
  check("login ok", (await call("POST", "/api/auth/login", { json: { phone: "9876500001", password: "1234" } })).status === 200);
  check("login wrong password 401", (await call("POST", "/api/auth/login", { json: { phone: "9876500001", password: "nope" } })).status === 401);
  check("no token 401", (await call("GET", "/api/me")).status === 401);
  const pm = await call("PATCH", "/api/me", { token: F1, json: { taluk: "Hunsur", lang: "en" } });
  check("profile update", pm.data.user?.taluk === "Hunsur" && pm.data.user.lang === "en", pm.data);
  check("fake Google token refused", (await call("POST", "/api/auth/google", { json: { idToken: "not-a-real-token", role: "farmer" } })).status === 401);

  console.log("Markets");
  const mk = await call("GET", "/api/markets", { token: B1 });
  check("9 markets", mk.data.markets?.length === 9, mk.data);
  const veg = mk.data.markets.find(x => x.key === "vegetables");
  const vi = await call("GET", `/api/markets/${veg.id}/items`, { token: B1 });
  const tomato = vi.data.items.find(i => i.key === "tomato");
  check("tomato in vegetables, no price yet", tomato && tomato.mandi === null, tomato);
  const search = await call("GET", `/api/items?q=${encodeURIComponent("ಟೊಮೆಟೊ")}`, { token: B1 });
  check("Kannada item search", search.data.items?.[0]?.key === "tomato", search.data);

  console.log("Uploads & posts");
  const up = await upload(F1, jpeg());
  check("photo upload 201", up.status === 201 && up.data.kind === "image", up.data);
  const vid = await upload(F1, mp4(), "v.mp4");
  check("video upload", vid.data.kind === "video", vid.data);
  check("text file refused", (await upload(F1, Buffer.from("hello world, not a photo"), "a.txt")).status === 400);
  const file = await fetch(BASE + up.data.url, { headers: { range: "bytes=0-9" } });
  check("file served with range", file.status === 206 && (await file.arrayBuffer()).byteLength === 10);
  const newPost = (token, mediaIds, extra = {}) => call("POST", "/api/posts", { token, json: { itemId: tomato.id, quantity: 500, unit: "kg", price: 18, description: "Fresh tomato", mediaIds, ...extra } });
  check("post without photo 400", (await newPost(F1, [])).status === 400);
  const p1 = await newPost(F1, [up.data.id, vid.data.id]);
  check("farmer creates post", p1.status === 201 && p1.data.post.photos.length === 1 && p1.data.post.video, p1.data);
  check("price per kg filled", p1.data.post.pricePerKg === 18, p1.data.post);
  const up2 = await upload(F2, jpeg());
  check("cannot use someone else's upload", (await newPost(F2, [up.data.id])).status === 400);
  const p2 = await newPost(F2, [up2.data.id], { price: 15, quantity: 2, unit: "quintal", availableFrom: null });
  check("quintal price → per kg", p2.data.post?.pricePerKg === 0.15, p2.data);
  const v1 = await upload(F1, androidVoice(), "d.m4a", true), v2 = await upload(F1, androidVoice(), "d2.m4a", true), ph2 = await upload(F1, jpeg());
  const pv = await newPost(F1, [ph2.data.id, v1.data.id]);
  check("post with a voice description", pv.status === 201 && pv.data.post.voice?.endsWith(".m4a"), pv.data);
  check("two voice descriptions refused", (await newPost(F1, [ph2.data.id, v1.data.id, v2.data.id])).status === 400);
  await call("DELETE", `/api/posts/${pv.data.post.id}`, { token: F1 });
  const up3 = await upload(F2, jpeg());
  const future = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  const p3 = await newPost(F2, [up3.data.id], { availableFrom: future, price: 20 });
  check("future harvest post", p3.data.post?.availableFrom === future, p3.data);
  check("buyer cannot post 403", (await newPost(B1, [up.data.id])).status === 403);

  console.log("Privacy: farmers see only their own posts");
  check("farmer feed 403", (await call("GET", "/api/posts", { token: F1 })).status === 403);
  check("farmer opens other farmer's post 403", (await call("GET", `/api/posts/${p2.data.post.id}`, { token: F1 })).status === 403);
  const mine = await call("GET", "/api/posts/mine", { token: F1 });
  check("farmer mine = own only", mine.data.posts.length === 1 && mine.data.posts[0].id === p1.data.post.id, mine.data);
  check("farmer cannot edit other's post 403", (await call("PATCH", `/api/posts/${p2.data.post.id}`, { token: F1, json: { price: 1 } })).status === 403);

  console.log("Buyer feed");
  const feed = await call("GET", "/api/posts", { token: B1 });
  check("buyer sees 3 posts", feed.data.posts?.length === 3, feed.data);
  check("nearest first (Mysuru farmer first)", feed.data.posts[0].farmer.name === "Ramesh" && feed.data.posts[0].km === 0, feed.data.posts.map(p => [p.farmer.name, p.km]));
  check("feed has no phone numbers", !JSON.stringify(feed.data).includes("98765000"));
  const near = await call("GET", "/api/posts?maxKm=10", { token: B1 });
  check("maxKm=10 → only Mysuru post", near.data.posts.length === 1, near.data.posts.map(p => p.km));
  const cheap = await call("GET", "/api/posts?sort=cheap", { token: B1 });
  check("sort cheap", cheap.data.posts[0].pricePerKg === 0.15);
  const q = await call("GET", `/api/posts?item=${tomato.id}&q=fresh`, { token: B1 });
  check("filter item + text", q.data.posts.length === 3);
  const det = await call("GET", `/api/posts/${p1.data.post.id}`, { token: B1 });
  check("buyer post detail", det.status === 200 && det.data.saved === false && det.data.chatId === null, det.data);
  check("save toggles", (await call("POST", `/api/posts/${p1.data.post.id}/save`, { token: B1 })).data.saved === true);
  check("saved list", (await call("GET", "/api/saved", { token: B1 })).data.posts.length === 1);
  const ph = await call("POST", `/api/posts/${p1.data.post.id}/call`, { token: B1 });
  check("call gives farmer phone", ph.data.phone === "9876500001", ph.data);

  console.log("Chat");
  const ch = await call("POST", "/api/chats", { token: B1, json: { postId: p1.data.post.id } });
  check("buyer opens chat", ch.data.chatId > 0, ch.data);
  check("same chat again", (await call("POST", "/api/chats", { token: B1, json: { postId: p1.data.post.id } })).data.chatId === ch.data.chatId);
  check("farmer list empty before first message", (await call("GET", "/api/chats", { token: F1 })).data.chats.length === 0);
  const m1 = await call("POST", `/api/chats/${ch.data.chatId}/messages`, { token: B1, json: { text: "ನಮಸ್ಕಾರ, 100 kg ಬೇಕು" } });
  check("buyer sends message", m1.status === 201, m1.data);
  const fl = await call("GET", "/api/chats", { token: F1 });
  check("farmer sees chat with 1 unread", fl.data.chats.length === 1 && fl.data.chats[0].unread === 1 && fl.data.chats[0].other.name === "Suresh", fl.data);
  const nb = await call("GET", "/api/notifications", { token: F1 });
  check("unread chat badge", nb.data.unreadChats === 1, nb.data);
  const msgs = await call("GET", `/api/chats/${ch.data.chatId}/messages`, { token: F1 });
  check("farmer reads messages", msgs.data.messages.length === 1);
  check("now read", (await call("GET", "/api/chats", { token: F1 })).data.chats[0].unread === 0);
  await call("POST", `/api/chats/${ch.data.chatId}/messages`, { token: F1, json: { text: "Sari, ₹18" } });
  const newer = await call("GET", `/api/chats/${ch.data.chatId}/messages?after=${m1.data.message.id}`, { token: B1 });
  check("poll ?after returns only new", newer.data.messages.length === 1 && newer.data.messages[0].text === "Sari, ₹18", newer.data);
  check("buyer sees seen receipt", newer.data.seenUpTo === m1.data.message.id, newer.data);
  const voice = await upload(B1, Buffer.concat([Buffer.from([0, 0, 0, 0x1c]), Buffer.from("ftypM4A "), Buffer.alloc(100, 2)]), "v.m4a");
  check("voice note upload", voice.data.kind === "audio", voice.data);
  check("send voice note", (await call("POST", `/api/chats/${ch.data.chatId}/messages`, { token: B1, json: { type: "audio", uploadId: voice.data.id } })).status === 201);
  check("Android voice note without hint looks like video", (await upload(B1, androidVoice(), "r.m4a")).data.kind === "video");
  const av = await upload(B1, androidVoice(), "r.m4a", true);
  check("Android voice note with ?as=audio is audio", av.data.kind === "audio" && av.data.url.endsWith(".m4a"), av.data);
  check("send Android voice note", (await call("POST", `/api/chats/${ch.data.chatId}/messages`, { token: B1, json: { type: "audio", uploadId: av.data.id } })).status === 201);
  const loc = await call("POST", `/api/chats/${ch.data.chatId}/messages`, { token: F1, json: { type: "location", lat: 12.3051, lng: 76.6551, text: "Hunsur Road, Mysuru, Karnataka 570017" } });
  check("share location (old messages table was rebuilt)", loc.status === 201 && loc.data.message.lat === 12.3051 && loc.data.message.text.includes("570017"), loc.data);
  check("location outside India refused", (await call("POST", `/api/chats/${ch.data.chatId}/messages`, { token: F1, json: { type: "location", lat: 51.5, lng: -0.1 } })).status === 400);
  const all = await call("GET", `/api/chats/${ch.data.chatId}/messages`, { token: B1 });
  check("location message returned with lat/lng", all.data.messages.some(m => m.type === "location" && m.lng === 76.6551));
  check("other buyer cannot read chat 404", (await call("GET", `/api/chats/${ch.data.chatId}/messages`, { token: B2 })).status === 404);
  check("farmer can call buyer from chat", (await call("POST", `/api/chats/${ch.data.chatId}/call`, { token: F1 })).data.phone === "9876500003");

  console.log("Block & report");
  check("farmer blocks buyer", (await call("POST", "/api/blocks", { token: F1, json: { userId: b1.data.user.id } })).data.blocked === true);
  const fb = await call("GET", "/api/posts", { token: B1 });
  check("blocked farmer's posts hidden", fb.data.posts.every(p => p.farmer.name !== "Ramesh"), fb.data.posts.map(p => p.farmer.name));
  check("blocked: cannot message", (await call("POST", `/api/chats/${ch.data.chatId}/messages`, { token: B1, json: { text: "hi" } })).status === 403);
  await call("POST", "/api/blocks", { token: F1, json: { userId: b1.data.user.id, block: false } });
  check("unblock restores", (await call("GET", "/api/posts", { token: B1 })).data.posts.length === 3);
  check("report post", (await call("POST", "/api/reports", { token: B1, json: { postId: p2.data.post.id, reason: "Wrong photo" } })).status === 201);

  console.log("Admin");
  check("admin API without login 401", (await call("GET", "/api/admin/stats")).status === 401);
  check("app token is not admin", (await call("GET", "/api/admin/stats", { token: B1 })).status === 401);
  check("admin wrong password", (await call("POST", "/api/admin/login", { json: { username: "admin", password: "x" } })).status === 401);
  const al = await call("POST", "/api/admin/login", { json: { username: "admin", password: "admin-pass-123" } });
  const cookie = (al.headers.get("set-cookie") || "").split(";")[0];
  check("admin login sets cookie", al.status === 200 && cookie.startsWith("fa_admin="), al.data);
  const st = await call("GET", "/api/admin/stats", { cookie });
  check("admin stats", st.data.farmers === 2 && st.data.buyers === 2 && st.data.activePosts === 3 && st.data.openReports === 1, st.data);
  check("cross-site admin write blocked", (await fetch(BASE + "/api/admin/ads", { method: "POST", headers: { cookie, origin: "https://evil.example", "content-type": "application/json" }, body: "{}" })).status === 403);

  check("no ads before admin adds", (await call("GET", "/api/ads", { token: B1 })).data.ads.length === 0);
  const ad = await call("POST", "/api/admin/ads", { cookie, json: { title: "Seeds 20% off", body: "At KVK Mysuru", audience: "all" } });
  check("admin adds ad", ad.status === 201, ad.data);
  await call("POST", "/api/admin/ads", { cookie, json: { title: "Farmers only", audience: "farmer" } });
  await call("POST", "/api/admin/ads", { cookie, json: { title: "Belagavi only", district: "belagavi" } });
  const ab = await call("GET", "/api/ads", { token: B1 });
  check("buyer in Mysuru sees 1 ad", ab.data.ads.length === 1 && ab.data.ads[0].title === "Seeds 20% off", ab.data.ads.map(a => a.title));
  check("farmer sees 2 ads", (await call("GET", "/api/ads", { token: F1 })).data.ads.length === 2);
  check("Belagavi buyer sees 2 ads", (await call("GET", "/api/ads", { token: B2 })).data.ads.length === 2);
  await call("PATCH", `/api/admin/ads/${ad.data.ad.id}`, { cookie, json: { active: false } });
  check("hidden ad gone", (await call("GET", "/api/ads", { token: B1 })).data.ads.length === 0);

  console.log("Mandi prices");
  const sync = await call("POST", "/api/admin/prices", { cookie });
  check("first sync backfills from the date-wise dataset", sync.data.ok && sync.data.rows === 6 && /30 day/.test(sync.data.message), sync.data);
  check("unmatched names are listed", /Unknown Thing \(1\)/.test(sync.data.message), sync.data.message);
  const ip = await call("GET", `/api/items/${tomato.id}`, { token: B1 });
  check("Karnataka range for tomato", ip.data.mandi?.min === 800 && ip.data.mandi.max === 1600 && ip.data.mandi.mandis === 2, ip.data.mandi);
  check("per kg", ip.data.mandi.modalKg === 13, ip.data.mandi);
  check("nearest mandi first (Mysuru)", ip.data.mandis[0].district === "mysuru" && ip.data.mandis[0].km === 0, ip.data.mandis);
  check("near you price", ip.data.nearYouKg === 14, ip.data.nearYouKg);
  check("30-day trend has yesterday and today", ip.data.trend.length === 2 && ip.data.trend[1].date === today, ip.data.trend);
  check("app asking range", ip.data.app?.min === 0.15 && ip.data.app.max === 20, ip.data.app);
  const vi2 = await call("GET", `/api/markets/${veg.id}/items`, { token: F1 });
  check("market list shows tomato price", vi2.data.items.find(i => i.key === "tomato").mandi.modal === 1300);
  const tur = (await call("GET", "/api/items?q=tur", { token: F1 })).data.items[0];
  check("new-style name maps (Red gram/Arhar/Tur(whole) → tur)", (await call("GET", `/api/items/${tur.id}`, { token: F1 })).data.mandi?.modal === 9208);
  const cow = (await call("GET", "/api/items?q=cow", { token: F1 })).data.items[0];
  const cowP = await call("GET", `/api/items/${cow.id}`, { token: F1 });
  check("cow has a per-animal mandi price, no per-kg", cow.price_basis === "head" && cowP.data.mandi?.modal === 50000 && cowP.data.mandi.modalKg === null && cowP.data.mandis[0].modalKg === null, cowP.data.mandi);
  check("later syncs read only the last 3 days", /3 day/.test((await call("POST", "/api/admin/prices", { cookie })).data.message));
  check("privacy page", (await fetch(BASE + "/privacy")).status === 200);

  console.log("Alerts & notifications");
  check("alert on item without mandi price refused", (await call("POST", "/api/alerts", { token: F1, json: { itemId: (await call("GET", "/api/items?q=cow", { token: F1 })).data.items[0].id, pricePerKg: 5 } })).status === 400);
  const alr = await call("POST", "/api/alerts", { token: F1, json: { itemId: tomato.id, direction: "above", pricePerKg: 10 } });
  check("create alert", alr.status === 201, alr.data);
  await call("POST", "/api/admin/prices", { cookie });
  const nf = await call("GET", "/api/notifications", { token: F1 });
  check("alert fired as notification", nf.data.notifications.some(n => n.data?.type === "price"), nf.data);
  await call("POST", "/api/admin/prices", { cookie });
  check("alert fires once a day", (await call("GET", "/api/notifications", { token: F1 })).data.notifications.filter(n => n.data?.type === "price").length === 1);
  check("admin broadcast", (await call("POST", "/api/admin/notify", { cookie, json: { title: "Hi", body: "Rain tomorrow", role: "farmer" } })).data.sent === 2);

  console.log("Insights");
  await call("GET", `/api/posts?item=${tomato.id}`, { token: B1 });
  const bi = await call("GET", "/api/insights?maxKm=100", { token: B1 });
  const bt = bi.data.availableNow?.find(x => x.itemId === tomato.id);
  check("buyer: available now (2 posts, 700 kg)", bt?.posts === 2 && bt.quantityKg === 700, bi.data);
  check("buyer: coming soon", bi.data.comingSoon?.[0]?.earliest === future, bi.data.comingSoon);
  const fi = await call("GET", "/api/insights", { token: F1 });
  check("farmer: buyers want tomato", fi.data.buyersWant?.[0]?.itemId === tomato.id && fi.data.buyersWant[0].buyers === 1, fi.data);
  check("farmer: my post stats", fi.data.myPosts?.[0]?.calls >= 1 && fi.data.myPosts[0].chats === 1, fi.data.myPosts);
  check("farmer insights hide others' posts", !JSON.stringify(fi.data).includes("Lakshmi"));

  console.log("Post lifecycle & moderation");
  const sold = await call("PATCH", `/api/posts/${p1.data.post.id}`, { token: F1, json: { status: "sold" } });
  check("mark sold", sold.data.post?.status === "sold", sold.data);
  check("sold not in feed", (await call("GET", "/api/posts", { token: B2 })).data.posts.every(p => p.id !== p1.data.post.id));
  const ren = await call("PATCH", `/api/posts/${p1.data.post.id}`, { token: F1, json: { renew: true, price: 20 } });
  check("renew → active + new price", ren.data.post?.status === "active" && ren.data.post.price === 20, ren.data);
  check("admin removes post", (await call("PATCH", `/api/admin/posts/${p2.data.post.id}`, { cookie, json: { status: "removed", reason: "Fake" } })).status === 200);
  check("removed post gone for buyer", (await call("GET", `/api/posts/${p2.data.post.id}`, { token: B1 })).status === 404);
  check("farmer cannot re-open removed post", (await call("PATCH", `/api/posts/${p2.data.post.id}`, { token: F2, json: { status: "active" } })).status === 403);
  check("farmer deletes post", (await call("DELETE", `/api/posts/${p3.data.post.id}`, { token: F2 })).status === 200);
  check("deleted not in mine", (await call("GET", "/api/posts/mine", { token: F2 })).data.posts.every(p => p.id !== p3.data.post.id));
  check("admin verifies farmer", (await call("PATCH", `/api/admin/users/${f1.data.user.id}`, { cookie, json: { verified: true } })).data.user.verified === 1);
  check("verified badge in feed", (await call("GET", "/api/posts", { token: B1 })).data.posts.find(p => p.farmer.name === "Ramesh")?.farmer.verified === true);
  await call("PATCH", `/api/admin/users/${f2.data.user.id}`, { cookie, json: { blocked: true } });
  check("blocked user logged out", (await call("GET", "/api/me", { token: F2 })).status === 401);
  check("blocked user cannot log in", (await call("POST", "/api/auth/login", { json: { phone: "9876500002", password: "1234" } })).status === 403);

  console.log("Password");
  check("change password", (await call("POST", "/api/me/password", { token: B2, json: { oldPassword: "1234", newPassword: "5678" } })).status === 200);
  check("new password works", (await call("POST", "/api/auth/login", { json: { phone: "9876500004", password: "5678" } })).status === 200);
  check("logout", (await call("POST", "/api/auth/logout", { token: B2 })).status === 200 && (await call("GET", "/api/me", { token: B2 })).status === 401);
}

main();
