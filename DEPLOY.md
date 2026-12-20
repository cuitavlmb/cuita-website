# Namma Raithara Marukatte (ನಮ್ಮ ರೈತರ ಮಾರುಕಟ್ಟೆ) — complete setup & deployment guide

Everything needed to run the farmers' market app from zero: accounts and keys, the server, the domain, the phone app, updates, backups and fixes.

> **Never put keys or passwords in this file or in git.** They go only in the places named below (`/etc/raitha.env` on the server, `web/.env.local` on the PC, `web/secrets/`, `mobile/android/app/google-services.json`). All of these are git-ignored.

---

## 0. What is where

| Part | Where |
|---|---|
| Code | GitHub `cuitavlmb/cuita-website`, branch **`raitha-santhe`** (separate from `main` = cuitatech.com and `cuita-demo` = school demo; never merge them) |
| PC folder | `C:\Users\DELL\Desktop\farmer-app` (`web/` = server + admin website, `mobile/` = Android app, `logo/`, `release/` = built APK) |
| Server (VM) | Google Cloud VM **cuita-demo-server**, zone `us-central1-f`, IP **34.45.239.162**. Shared with the CUITA School demo but fully separate |
| Website / API | **https://santhe.cuitatech.com** (admin: `/admin`, privacy: `/privacy`) |
| Server files on VM | code `/build/raitha/app`, data `/var/lib/raitha` (farm.db + uploads), settings `/etc/raitha.env`, Firebase key `/build/raitha/app/web/secrets/firebase-service-account.json` |
| Service | systemd `raitha` on port **3100** (the school demo uses 3000/3001; don't touch `cuita@…`) |
| nginx site | `/etc/nginx/sites-available/raitha` (school site `cuita` stays as is) |
| App ID | `com.cuita.raithasanthe` (permanent; never change) |

| Account | Used for | Cost |
|---|---|---|
| data.gov.in | Karnataka mandi prices (Agmarknet) | Free |
| Google Cloud project **`raitha-santhe`** | "Continue with Google" sign-in | Free |
| Firebase project **`raitha-santhe-db771`** | Push notifications | Free |
| Google Cloud VM (existing) | Server | No extra cost (shared VM) |
| Hostinger (cuitatech.com) | DNS record `santhe` | Free (domain already owned) |
| Google Play Console (later) | Publishing on Play Store | $25 one time |

---

## 1. Accounts and keys (one time)

### 1.1 data.gov.in API key (mandi prices)
1. Open **https://www.data.gov.in** → **Sign In / Register** (top right).
2. It opens the government login (**MeriPehchaan / JanParichay**). Check the address bar shows `meripehchaan.gov.in`. Register or log in with mobile/email. If it asks for **Aadhaar eKYC**, enter Aadhaar → OTP on the Aadhaar-linked mobile.
3. On **"Authorize App — Open Government Data Platform India"** click **Allow**. It only shares name, date of birth, gender and mobile with data.gov.in.
4. Back on data.gov.in, click **DASHBOARD** (left of your name) → **API Key** / **My API Key** → **Generate** → copy the long key (starts with `579b464db66ec23bdd000001…`).
5. Test it in a browser (replace `YOUR_KEY`). It should show JSON with `"records"`:
   `https://api.data.gov.in/resource/35985678-0d79-46b4-9ed6-6f13308a1d24?api-key=YOUR_KEY&format=json&limit=5&filters[State]=Karnataka`
6. The key goes in **`DATA_GOV_API_KEY`** (server settings, step 3.3).

Datasets the server uses:
- **Variety-wise Daily Market Prices** (`35985678-…`): any date. The first sync fills 30 days; then every 4 hours it reads the last 3 days.
- Fallback: **Current Daily Price** (`9ef84268-…`): today only.

### 1.2 Google sign-in ("Continue with Google")
1. **https://console.cloud.google.com** → project picker → **New Project** → name `raitha-santhe` → Create → select it.
2. ☰ → **APIs & Services → OAuth consent screen** ("Google Auth Platform") → **Get started**:
   - App name **Namma Raithara Marukatte**, support email, audience **External**, contact email → Create.
3. **Branding**:
   - App logo: `farmer-app/logo/logo-A2.png`
   - App home page `https://santhe.cuitatech.com`
   - Privacy policy `https://santhe.cuitatech.com/privacy`
   - Authorized domain `cuitatech.com`
   - Save.
4. **Audience**: while testing, add **Test users** (only these Gmail accounts can use Google sign-in). When ready for everyone, click **Publish app**.
5. **Clients → Create client → Web application** (name `Raitha server`) → copy the **Client ID**. This is the **Web client ID**, used by the server *and* the app build.
6. **Clients → Create client → Android**:
   - Package `com.cuita.raithasanthe`
   - SHA-1 of the signing key. The PC debug key is `73:9D:A8:D7:CA:CE:CA:3C:B3:8A:03:1D:2C:4C:31:C3:8E:12:00:06`. When a release key is made, add another Android client with its SHA-1.
7. Current IDs (not secret):
   - Web `1073243763886-kjmmvvc21d931nt0c4k9mmbvkrjqfuuh.apps.googleusercontent.com`
   - Android `1073243763886-2dmub0gop3jjt7e4g9l2j1ofllr79ehf.apps.googleusercontent.com`

### 1.3 Firebase (push notifications)
1. **https://console.firebase.google.com** → **Create a project** → name it (ours: `raitha-santhe-db771`) → Analytics optional → Create.
2. Project home → **Android** icon:
   - Package `com.cuita.raithasanthe`
   - Nickname `Namma Raithara Marukatte`
   - SHA-1 as above
   - **Register** → **Download `google-services.json`** → skip the code steps.
3. ⚙️ **Project settings → Cloud Messaging**: **Firebase Cloud Messaging API (V1)** must say *Enabled*. If not: ⋮ → Manage in Cloud Console → Enable.
4. ⚙️ **Project settings → Service accounts → Generate new private key** → a `.json` file downloads. **This is secret.**
5. Where they go:
   - `google-services.json` → `mobile/android/app/google-services.json` (app build).
   - Private key → the server (step 3.6). For local tests: `web/secrets/firebase-service-account.json`.
   - Don't use the school apps' keys (`cuita-school-…`, `jnana-dweepa-…`).

### 1.4 Domain (Hostinger DNS)
1. hPanel → **Domains → cuitatech.com → DNS / Nameservers → DNS records**.
2. **Add record**: Type **A**, Name **`santhe`**, Points to **34.45.239.162**, TTL 3600 → Add. Leave the other records (MX, www, @) alone.
3. Check after 5–30 minutes: `nslookup santhe.cuitatech.com 1.1.1.1` should show `34.45.239.162`.

---

## 2. On the PC (developer)

- Tools: Node 20, Flutter 3.41+, Git (already installed).
- `web/.env.local` (git-ignored) for local runs:
  ```
  DATA_GOV_API_KEY=<data.gov.in key>
  GOOGLE_CLIENT_IDS=<web client id>,<android client id>
  ```
- Run the server locally: `cd web && npm install && npm run make-admin -- admin <password> && npm run dev` → http://localhost:3000/admin
- Tests (build + 116 end-to-end checks on a temporary database): `cd web && npm run test:api`
- Send changes to GitHub (only this branch):
  ```bash
  cd C:\Users\DELL\Desktop\farmer-app
  git add -A && git commit -m "what changed" && git push origin master:raitha-santhe
  ```

---

## 3. Server: first-time setup on the VM

Google Cloud → Compute Engine → VM instances → **SSH** next to `cuita-demo-server`. Paste one block at a time and wait for it to finish.

### 3.1 Code
```bash
sudo mkdir -p /build/raitha /var/lib/raitha && sudo chown -R $USER:$USER /build/raitha /var/lib/raitha
git clone -b raitha-santhe --single-branch https://github.com/cuitavlmb/cuita-website.git /build/raitha/app
```
If git asks for a login: username `cuitavlmb`, and a GitHub **Personal Access Token** as the password.

### 3.2 Build
```bash
cd /build/raitha/app/web && npm ci && npm run build
```
It takes 3–6 minutes and should end with a list of routes and no "Error".

### 3.3 Settings (put the real key in place of `PASTE_DATA_GOV_KEY`)
```bash
sudo tee /etc/raitha.env > /dev/null <<'EOF'
NODE_ENV=production
DATA_DIR=/var/lib/raitha
DATA_GOV_API_KEY=PASTE_DATA_GOV_KEY
GOOGLE_CLIENT_IDS=1073243763886-kjmmvvc21d931nt0c4k9mmbvkrjqfuuh.apps.googleusercontent.com,1073243763886-2dmub0gop3jjt7e4g9l2j1ofllr79ehf.apps.googleusercontent.com
HELPLINE_PHONE=
EOF
sudo chmod 600 /etc/raitha.env
```
Optional settings:
- `HELPLINE_PHONE=9xxxxxxxxx` shows "Call helpline" in the app.
- `PRICE_SYNC_HOURS=4` sets how often prices are fetched.

### 3.4 Admin login for the website
```bash
cd /build/raitha/app/web && DATA_DIR=/var/lib/raitha npm run make-admin -- admin YourOwnStrongPassword
```
Run the same command again to **reset a forgotten admin password**.

### 3.5 Service (starts again after every reboot)
```bash
sudo tee /etc/systemd/system/raitha.service > /dev/null <<EOF
[Unit]
Description=Namma Raithara Marukatte
After=network.target
[Service]
User=$USER
WorkingDirectory=/build/raitha/app/web
EnvironmentFile=/etc/raitha.env
ExecStart=/usr/bin/npm start -- -p 3100
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload && sudo systemctl enable --now raitha
sleep 12 && curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3100/api/meta
```
Expect `200`.

### 3.6 Firebase key (push notifications)
1. In the SSH window: ⚙️ / **UPLOAD FILE** → choose the Firebase private-key `.json` (step 1.3.4).
2. Then (use the real file name):
```bash
mkdir -p /build/raitha/app/web/secrets
mv ~/raitha-santhe-db771-firebase-adminsdk-*.json /build/raitha/app/web/secrets/firebase-service-account.json
chmod 600 /build/raitha/app/web/secrets/firebase-service-account.json
sudo systemctl restart raitha
```

### 3.7 nginx (web address)
```bash
sudo tee /etc/nginx/sites-available/raitha > /dev/null <<'EOF'
server {
  listen 80;
  server_name santhe.cuitatech.com;
  client_max_body_size 70m;
  location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;
  }
}
EOF
sudo ln -sf /etc/nginx/sites-available/raitha /etc/nginx/sites-enabled/raitha
sudo nginx -t && sudo systemctl reload nginx
curl -s -o /dev/null -w "%{http_code}\n" -H "Host: santhe.cuitatech.com" http://127.0.0.1/api/meta
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1/parent-login
```
Expect `200` (farmer app) and `200` (school demo, unchanged).

### 3.8 HTTPS (after the DNS record from 1.4 works)
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d santhe.cuitatech.com --redirect -m cuita.vlmb@gmail.com --agree-tos -n
```
Expect "Successfully deployed certificate". The certificate renews automatically.

### 3.9 Update command (for all later updates)
```bash
sudo tee /usr/local/bin/update-raitha > /dev/null <<'EOF'
#!/bin/bash
set -e
cd /build/raitha/app && git pull origin raitha-santhe
cd web && npm ci && npm run build
sudo systemctl restart raitha
sleep 10; echo "raitha -> $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/api/meta)  (expect 200)"
EOF
sudo chmod +x /usr/local/bin/update-raitha
```

### 3.10 First run
1. Open **https://santhe.cuitatech.com/admin** → log in (`admin` + your password).
2. **Mandi prices → Fetch prices now**. It takes about 1.5 minutes. Expect "…records for 30 day(s)… saved".
3. **Ads → New ad** to add the first ads. **Send message** to test notifications.

---

## 4. Updating later
1. **PC:** commit and push (section 2).
2. **VM (SSH):**
   ```bash
   update-raitha
   ```
   Without the update command:
   ```bash
   cd /build/raitha/app && git pull origin raitha-santhe && cd web && npm ci && npm run build && sudo systemctl restart raitha
   ```
3. Browser: **Ctrl+F5** on https://santhe.cuitatech.com.

Database changes apply by themselves when the server starts, and existing data is kept.

---

## 5. Building the Android app (APK)

Needs: `mobile/android/app/google-services.json` (step 1.3).

**One APK for all phones:**
```bash
cd C:\Users\DELL\Desktop\farmer-app\mobile
flutter build apk --release --dart-define=API_BASE_URL=https://santhe.cuitatech.com --dart-define=GOOGLE_SERVER_CLIENT_ID=1073243763886-kjmmvvc21d931nt0c4k9mmbvkrjqfuuh.apps.googleusercontent.com
```
- Output: `mobile/build/app/outputs/flutter-apk/app-release.apk`. Copy it to `release/NammaRaitharaMarukatte.apk`.
- It takes 30–45 minutes on this PC. If Gradle says *"Could not move temporary workspace"*, just run it again (a Windows file-lock problem).
- `--split-per-abi` makes smaller files per phone type (~20 MB each), but you then have to choose the right one per phone.

**Release signing key (needed before the Play Store, recommended before many installs):**
```bash
keytool -genkey -v -keystore C:\Users\DELL\raitha-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias raitha
```
Create `mobile/android/key.properties` (git-ignored):
```
storePassword=...
keyPassword=...
keyAlias=raitha
storeFile=C:\\Users\\DELL\\raitha-release.jks
```
Then:
- `keytool -list -v -keystore C:\Users\DELL\raitha-release.jks -alias raitha` → add its **SHA-1** as a second Android OAuth client (1.2.6) and in Firebase (1.3).
- Keep the `.jks` file and its passwords **safe and backed up**. Losing them means the app can never be updated on the Play Store.
- Phones with an APK signed by the old (debug) key must uninstall once before installing a release-key APK.

**Install on a phone:**
1. Send the APK to the phone (WhatsApp as a *document*, or Drive) → tap it → allow **Install unknown apps** if asked → **Install**.
2. If Play Protect warns, tap **More details → Install anyway** (normal before the Play Store).
3. A newer APK with the same key installs over the old one, and logins stay.

---

## 5b. Google Play Store (Android only)

**Upload key (already created):** `C:\Users\DELL\.raitha-keys\raitha-upload.jks` (alias `upload`). The password is in `C:\Users\DELL\.raitha-keys\key.properties.backup` and in `mobile/android/key.properties` (git-ignored). **Back up the whole `.raitha-keys` folder** (Drive or a pen drive). It's needed for every future update.
- Upload key SHA-1: `3B:F0:C3:86:BD:0C:BB:8A:74:D8:A4:53:AB:17:62:EA:D7:11:16:DE`
- Upload key SHA-256: `E8:F6:30:78:CE:83:C3:61:31:46:24:35:DD:BD:DD:53:B6:7C:0B:71:DD:13:D9:22:1C:44:95:04:47:67:DC:99`

**Build the bundle:**
```bash
cd C:\Users\DELL\Desktop\farmer-app\mobile
flutter build appbundle --release --dart-define=API_BASE_URL=https://santhe.cuitatech.com --dart-define=GOOGLE_SERVER_CLIENT_ID=1073243763886-kjmmvvc21d931nt0c4k9mmbvkrjqfuuh.apps.googleusercontent.com
```
- Output: `mobile/build/app/outputs/bundle/release/app-release.aab`. Copy it to `release/NammaRaitharaMarukatte-<version>.aab`.
- **Before every new upload, raise the version** in `mobile/pubspec.yaml`: `version: 1.0.0+1` → `1.0.1+2` → `1.0.2+3`… The number after `+` must always go up.

**Register the keys** (once):
1. Google Cloud (`raitha-santhe`) → Google Auth Platform → **Clients → Create client → Android** → package `com.cuita.raithasanthe` + **upload SHA-1**.
2. Firebase (`raitha-santhe-db771`) → Project settings → Android app → **Add fingerprint** → upload SHA-1 and SHA-256.
3. After the first upload to Play: Play Console → **Test and release → Setup → App signing** → copy the **App signing key certificate SHA-1** → add it the same way in both places (Google Cloud Android client + Firebase fingerprint). Without this, "Continue with Google" fails for people who install from the Play Store.

**Play Console, first time** (https://play.google.com/console, $25 one time + identity verification):
1. **Create app:** name *Namma Raithara Marukatte*, default language, **App**, **Free**, accept the declarations.
2. **Dashboard → Set up your app:**
   - Privacy policy: `https://santhe.cuitatech.com/privacy`
   - App access: "Some functionality is restricted" → give reviewers a test **phone number + password** (create a buyer and a farmer test account).
   - Ads: **Yes** (admin ads in the Ads tab).
   - Content rating: fill the questionnaire (marketplace, user chat → users can interact).
   - Target audience: **18+**.
   - Data safety: collects name, phone number, email (Google sign-in), approximate and precise location, photos, videos, audio (voice messages), in-app messages. Purpose: app functionality. Encrypted in transit: yes. Users can request deletion: yes (helpline / email). Not sold or shared with third parties.
   - News app: No. Government app: No. Financial features: None.
3. **Store listing:**
   - App name.
   - Short description (80 characters), e.g. *"ರೈತರಿಂದ ನೇರ ಖರೀದಿ · Buy direct from Karnataka farmers"*.
   - Full description (Kannada + English).
   - App icon **512×512** (`logo/logo-A2.png`, resized).
   - Feature graphic **1024×500**.
   - **2–8 phone screenshots.**
4. **Testing:**
   - **Internal testing** → Create release → choose **"Use Google-generated key"** (Play App Signing) → upload the `.aab` → release notes → Save → Roll out → add tester emails → share the opt-in link.
   - New **personal** developer accounts must run a **Closed test with at least 12 testers for 14 days** before production access. Organisation accounts don't need this.
5. **Production** → Create release → the same `.aab` (or newer) → Review → Roll out. Google reviews it in about 1–7 days.

**Phones with the old APK** (signed with the PC debug key) must **uninstall once** before installing from the Play Store or a new release-signed APK.

## 6. Test checklist after each release
1. The icon and name **Namma Raithara Marukatte** appear on the home screen.
2. **Farmer:** sign up → **Use my location** fills village/taluk/district → add a post with photos, video and **voice description**.
3. **Buyer:** sees the post nearest first → **Chat**, **Call**, **View on map**.
4. Chat: text, photo, **🎤 voice message**, **➕ → Share my location** → the other phone sees the address → **Directions** opens Google Maps.
5. Close the app on phone A, send a chat from phone B → A gets a **notification**.
6. **Market** → Vegetables → Tomato: Karnataka price range, nearest mandis, 30-day chart, 🔔 price alert.
7. Admin → **Users**: email/login columns. **Posts**: remove/restore. **Reports**. **Send message**.

---

## 7. Admin website (https://santhe.cuitatech.com/admin)

| Tab | What it's for |
|---|---|
| Dashboard | Counts: farmers, buyers, posts, chats, reports, last price sync |
| Ads | Add ads (photo/video, link, phone, who sees it, district, dates); hide or delete. Only the admin can add ads |
| Users | Search by name, phone, email or village; **Verify** (✓ badge) or **Block** (logs them out, hides posts) |
| Posts | Remove bad posts (the farmer is notified with the reason) or restore them |
| Reports | Complaints from users; close when handled |
| Items | Rename items (Kannada/English), picture, Agmarknet names, price basis (quintal / per animal / other), hide |
| Mandi prices | **Fetch prices now**, sync log, and names in the government data not yet matched to an item |
| Send message | Notification to everyone / farmers / buyers / one district |

Account deletion requests (privacy policy promise): block the user under Users and tell them within 7 days.

---

## 8. Backups
All data is in `/var/lib/raitha`. Copy it out regularly:
```bash
sudo tar czf ~/raitha-backup-$(date +%F).tgz -C /var/lib raitha && ls -lh ~/raitha-backup-*.tgz
```
Download the file from the SSH window (⚙️ → **Download file** → path `/home/<you>/raitha-backup-YYYY-MM-DD.tgz`). Also keep copies of `/etc/raitha.env`, the Firebase key and the release `.jks`.

---

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| Site shows the school app / `401` for `/api/meta` with Host santhe | `sudo nginx -t`, check `/etc/nginx/sites-enabled/raitha` exists, `sudo systemctl reload nginx` |
| `502 Bad Gateway` | App not running: `sudo systemctl status raitha --no-pager`, `journalctl -u raitha -n 60 --no-pager` |
| Browser on the PC says "can't reach / NXDOMAIN" but phones work | The PC's DNS is broken (`fec0::` servers). Chrome → `chrome://settings/security` → **Use secure DNS → Cloudflare**, or set Windows DNS to `1.1.1.1` / `8.8.8.8` |
| No mandi prices | Admin → Mandi prices: "DATA_GOV_API_KEY is not set" → fix `/etc/raitha.env`, restart. Errors from data.gov.in → try again later (their site is sometimes slow) |
| An item shows no price | Admin → Mandi prices → "not matched" list → add that name to the item's Agmarknet names under **Items** |
| No notifications | Firebase key present (3.6)? APK built with `google-services.json`? Phone: Settings → Apps → Namma Raithara Marukatte → Notifications ON, Battery → Unrestricted |
| "Continue with Google" fails | Gmail must be a **test user** (until the app is published); the APK's signing SHA-1 must be in the Android OAuth client; `GOOGLE_CLIENT_IDS` on the server |
| Voice message / location does nothing | Phone Settings → Apps → the app → Permissions → Microphone / Location = Allow; GPS on |
| Out of memory during build | `free -h`; the VM has 2 GB + swap. Build when the school demo is quiet, or add swap |
| Forgot admin password | Run 3.4 again with a new password |
| Gradle "Could not move temporary workspace" (PC) | Run the build again |

---

## 10. Costs
- **Running:** ₹0 extra. data.gov.in, Google sign-in and Firebase push are free, and the VM is shared.
- **Later, optional:**
  - Google Play developer account: $25 one time.
  - OTP phone verification if added (Firebase: first 10 SMS/day free, then about ₹6/SMS; or MSG91 about ₹0.2/SMS after TRAI DLT registration, which needs PAN + GST or free Udyam registration).
  - A separate VM if traffic grows: about ₹1,200–1,500 a month.
