# Raitha Santhe (ರೈತ ಸಂತೆ) — farmers' market app

Buy/sell app for Karnataka farmers and buyers. Kannada first, with an English switch.

- `web/` — Next.js 16 + SQLite server: the API for the phone app, the admin panel at `/admin`, and the daily mandi price sync.
- `mobile/` — Flutter Android app for farmers and buyers.

## What it does

| | Farmer | Buyer |
|---|---|---|
| Tab 1 | **Sell**: own posts only, "Add post" in 5 steps (market → item → photos/video → quantity & price with today's mandi price as a hint → details by voice or typing) | **Buy**: every farmer's post, nearest first; search (also by voice), market chips, distance/sort/organic filters |
| Tab 2 | **Market**: market grid → items with today's Karnataka mandi range (₹/kg and ₹/quintal) → price page (min/avg/max, your district, 30-day trend, nearest mandis, "hear price", price alert) | same |
| Tab 3 | **Ads**: only ads the admin adds | same |
| Tab 4 | **Profile**: details, language, alerts, notifications, blocked people, help, helpline, password, logout | same, plus Saved posts |
| Top bar | Chats (text, photo, voice note, Call) and notifications, with badges | same |

Also: Analyze & plan (buyers: what's available near them now and soon, asking vs mandi price; farmers: what buyers near them search for, how their posts are doing), posts expire after 30 days with a reminder 3 days before, report and block, an admin "verified" badge, and screens that still open offline with the last saved data.

Privacy rules the server enforces: farmers can never load other farmers' posts (403); phone numbers are never in the feed and are given only when someone taps Call; blocked people cannot chat or call.

## Run locally

```bash
cd web
cp .env.example .env.local        # fill in what you have (all optional for a first run)
npm install
npm run make-admin -- admin <password-8+-chars>
npm run dev                       # http://localhost:3000/admin
npm run test:api                  # builds and runs 108 end-to-end API checks on a temporary database
```

```bash
cd mobile
flutter run --dart-define=API_BASE_URL=http://<PC-LAN-IP>:3000
# emulator: the default http://10.0.2.2:3000 already points at the PC
```

## Keys and accounts you need to supply

| What | Where it goes | Without it |
|---|---|---|
| data.gov.in API key (free: sign up → My Account → API key) | `DATA_GOV_API_KEY` in the server env | No mandi prices; items show only prices asked in the app |
| Google Cloud OAuth client IDs: an **Android** client (package `com.cuita.raithasanthe` + the SHA-1 of your signing key) and a **Web** client | Web client ID → server `GOOGLE_CLIENT_IDS` and app build `--dart-define=GOOGLE_SERVER_CLIENT_ID=...` | The "Continue with Google" button is hidden; phone + password still works |
| Firebase project with the Android app `com.cuita.raithasanthe` | `mobile/android/app/google-services.json` (app) and the service-account JSON → server `secrets/firebase-service-account.json` or `FCM_SERVICE_ACCOUNT_B64` | No push; badges refresh every 45 s while the app is open |
| Helpline number | `HELPLINE_PHONE` | The helpline row is hidden |
| Release signing key | `mobile/android/key.properties` + `.jks` | Release builds use the debug key (phones refuse updates built on another PC) |

## Mandi prices

The server reads Agmarknet's **"Variety-wise Daily Market Prices Data of Commodity"** (data.gov.in) for Karnataka, one date at a time. The first sync fills the last 30 days at once (about 20,000 rows from about 150 mandis, roughly 1.5 minutes). After that, every 4 hours (`PRICE_SYNC_HOURS`), it re-reads the last 3 days, because mandis report late. If that dataset is down, it falls back to "Current Daily Price…" (today only). It keeps 180 days.

- Names are matched ignoring spaces and punctuation, using each item's Agmarknet names (`web/src/lib/catalog.ts`; the admin can edit them under **Items**). Commodity names no item uses yet are listed in admin → **Mandi prices**, so they can be added.
- Each item has a price basis: `quintal` (the app also shows ₹/kg), `head` (animals, ₹ per animal) or `other` (e.g. coconuts, the mandi's own unit).
- When `CATALOG_VERSION` in `catalog.ts` goes up, existing databases get the new items and aliases once (anything the admin added is kept).

## Problems we hit and their fixes

See **[ISSUES-AND-FIXES.md](ISSUES-AND-FIXES.md)**: prices, DNS, notifications, voice, Play Store installs and Google sign-in `[16]`.

## Deploy

Step-by-step for cuita-demo-server (next to the CUITA School demo, fully separate): **[DEPLOY.md](DEPLOY.md)**. Code: branch `raitha-santhe` of `cuitavlmb/cuita-website`.

### Summary

1. VM with Node 20, nginx and certbot. Clone the repo to `/build/raitha/app`.
2. `/etc/raitha.env`: `DATA_DIR=/var/lib/raitha`, `DATA_GOV_API_KEY=...`, `GOOGLE_CLIENT_IDS=...`, `FCM_SERVICE_ACCOUNT_B64=...`, `HELPLINE_PHONE=...`.
3. `cd web && npm ci && npm run build && DATA_DIR=/var/lib/raitha npm run make-admin -- admin <password>`
4. systemd unit running `npm start -- -p 3000` with `EnvironmentFile=/etc/raitha.env`; nginx proxy with `client_max_body_size 70m` (videos up to 60 MB); HTTPS with certbot.
5. Build the app: `flutter build apk --release --dart-define=API_BASE_URL=https://<domain> --dart-define=GOOGLE_SERVER_CLIENT_ID=<web-client-id>`.

Back up `/var/lib/raitha` (the `farm.db` database and `uploads/`). It is the only state.

## Next steps (v2)

OTP check of phone numbers at sign-up, ratings after a deal, weather and crop advice, government scheme notices, transport booking, payments, iOS, other states, and compressing videos on the phone before upload.
