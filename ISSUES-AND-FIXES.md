# Namma Raithara Marukatte — problems we hit and how we fixed them

A record of every real problem met while building, deploying and publishing the app (December 2026), with the cause and the fix, so nobody has to rediscover them. Setup steps themselves are in [DEPLOY.md](DEPLOY.md).

> No keys or passwords are written here. Where a key matters, its *location* or public fingerprint is given.

---

## 1. Mandi prices (data.gov.in / Agmarknet)

### 1.1 Only today's prices; 30-day trend empty
- **Symptom:** the first sync with the live key returned only 9 Karnataka rows (a Sunday), and no history.
- **Cause:** the dataset first used, *"Current Daily Price…"* (`9ef84268-…`), only ever holds today's rows.
- **Fix:** switched to *"Variety-wise Daily Market Prices Data of Commodity"* (`35985678-0d79-46b4-9ed6-6f13308a1d24`). It accepts `filters[State]=Karnataka&filters[Arrival_Date]=DD/MM/YYYY`, so any past day can be fetched.
  - The first sync now back-fills **30 days** (about 20,000 rows, about 150 mandis, about 1.5 minutes).
  - Later syncs re-read the last 3 days, because mandis report late.
  - The old dataset is kept as a fallback (`web/src/lib/agmark.ts`).

### 1.2 Many items showed no price
- **Cause:** Agmarknet renamed commodities (e.g. `Red gram/Arhar/Tur(whole)`, `Ground Nut Seed`, `Sunflower/Sunflower Seed`), and spacing and punctuation vary.
- **Fix:**
  - Names are compared ignoring case, spaces and punctuation (`nameKey()`).
  - New aliases were added, plus 30+ Karnataka items seen in the live data (radish, knol khol, thondekai, avarekai, ragi variants, etc.) via `CATALOG_VERSION` in `web/src/lib/catalog.ts`. Existing databases are upgraded once, keeping admin edits.
  - Every sync lists the **names it could not match** (admin → Mandi prices), so the admin can map them under Items.

### 1.3 Animal prices shown "per kg"
- **Cause:** Agmarknet quotes cattle per animal, not per quintal.
- **Fix:** each item has a `price_basis` (`quintal` / `head` / `other`). ₹/kg is only worked out for `quintal`, the app shows "per animal" / "mandi rate", and price alerts are only offered for per-quintal crops.

---

## 2. Server / VM / domain

### 2.1 `401` when testing the new nginx site
- **Symptom:** `curl -H "Host: santhe.cuitatech.com" http://127.0.0.1/api/meta` gave 401 once.
- **Cause:** the farmer app service had only just started; the request reached the school demo app behind the default site.
- **Fix:** re-ran a few seconds later and got `200`. `nginx -T` confirmed both sites: `cuita` as `default_server`, `raitha` for `santhe.cuitatech.com`.

### 2.2 "This site can't be reached" / `NXDOMAIN` on the office PC
- **Cause 1:** the Hostinger **A record `santhe` → 34.45.239.162** had not been added yet. Added it; public DNS (1.1.1.1, 9.9.9.9) answered within minutes.
- **Cause 2:** the office PC still failed. Its DNS servers were the placeholder IPv6 addresses `fec0:0:0:ffff::1/2/3`, which don't answer, and it had cached "doesn't exist".
- **Fix:** `ipconfig /flushdns`, plus Chrome → Settings → Security → **Use secure DNS → Cloudflare**, or set Windows DNS to `1.1.1.1` / `8.8.8.8`. Phones on mobile data were never affected.

### 2.3 "This page couldn't load" right after an update
- **Cause:** the admin tab was open while `update-raitha` restarted the server.
- **Fix:** `Ctrl+Shift+R`. Checked from outside: `/admin`, its JS chunks and `/api/meta` all returned 200.

### 2.4 Admin login: wrong password
- **Cause:** the setup command contained the placeholder `ChooseAStrongPassword`.
- **Fix:** set a real one any time with
  `cd /build/raitha/app/web && DATA_DIR=/var/lib/raitha npm run make-admin -- admin <new-password>`

### 2.5 Slow first response
- **Measured:** server work about 0.25 s, but about 1 s per new connection.
- **Cause:** the VM is in **us-central1 (USA)**.
- **Option (not done):** a VM in **asia-south1 (Mumbai)** would be about 4× faster for Karnataka users (about ₹1,200–1,500 a month).

---

## 3. App features

### 3.1 Buyers couldn't choose a district / "Use my location" did nothing
- **Cause:** the district list is downloaded once at app start. If that failed (no network, domain not yet resolving), the list stayed empty forever. GPS errors (GPS off, permission refused) were silent.
- **Fix:**
  - The picker re-downloads the list when it's empty.
  - `findLocation()` opens the GPS settings or the app settings and says why.
  - GPS now also fills **village / taluk / district** from the **full address** (geocoding).

### 3.2 Voice typing didn't work (Samsung and others)
- **Cause:** speech-to-text relies on the phone's own recogniser, and many phones have no Kannada model.
- **Decision (owner):** voice must not depend on the phone, so we **removed speech-to-text**. Instead there are **voice recordings**: a voice description on posts (up to 2 minutes, any language) and voice messages in chat.

### 3.3 Chat voice messages wouldn't send
- **Cause:** Android records AAC in an **MP4 container** (brand `isom`). The server's file-type check saw "video" and the chat refused it ("Voice note not found").
- **Fix:** the app uploads voice with `?as=audio`, and the server then stores it as `audio/mp4` (`web/src/lib/media.ts`). Test: `npm run test:api`.

### 3.4 Push notifications never arrived
- **Cause 1:** the APKs built before Firebase was set up had no `google-services.json`. Rebuilt; the APK now contains project `raitha-santhe-db771`.
- **Cause 2:** the server had **no Firebase key**. The SSH window's "Upload file" hadn't worked, so the `mv` commands found nothing.
- **Fix:** created the key file on the VM by pasting it into
  `cat > /build/raitha/app/web/secrets/firebase-service-account.json <<'EOF' … EOF`
  then checked it with a one-line Python check (`OK raitha-santhe-db771`) and restarted. A dry-run send to Google returned 200.
- **⚠ Follow-up:** during this, the private key was pasted into a chat. **Rotate it:** Firebase → Service accounts → generate a new key → install it the same way → delete the old key ID starting `b2a96de968` in Google Cloud IAM.

### 3.5 Admin couldn't see users' email
- **Cause:** the admin users table had no email column (Google sign-ins did store it).
- **Fix:** Email and Login-type ("Google" / "Phone + password") columns, search by email, and email on the app's Profile.

### 3.6 Name and logo
- Renamed to **Namma Raithara Marukatte / ನಮ್ಮ ರೈತರ ಮಾರುಕಟ್ಟೆ** (Kannada label on Kannada phones).
- New logo `logo/logo-A2.png`, an **adaptive icon** (no white borders on Samsung), and the website favicon.
- Package name unchanged: `com.cuita.raithasanthe`.

---

## 4. Building and installing the app

### 4.1 Gradle "Could not move temporary workspace"
- **Cause:** a Windows file lock in the Gradle cache (antivirus/indexer).
- **Fix:** run the build again.

### 4.2 Two APK files confused testers
- **Fix:** build **one universal APK** (`flutter build apk --release`, without `--split-per-abi`) → `release/NammaRaitharaMarukatte.apk`.

### 4.3 "App not installed" / Play's "unreviewed … Something went wrong"
- **Cause:** a copy signed with a **different key** was already on the phone (debug-key APK vs upload-key APK vs Play-signed copy). Android never replaces an app with a differently-signed one, and Play only shows a vague error.
- **Fix:** **uninstall the old app first**, then install. Prefer installing via the **Play test link** so updates come from Play.

### 4.4 Play Console rejects a debug-signed bundle
- **Fix:** created an **upload key** outside the repo: `C:\Users\DELL\.raitha-keys\raitha-upload.jks` (alias `upload`). The password is in `mobile/android/key.properties` (git-ignored) and in a backup in the same folder.
  - Upload key SHA-1 `3B:F0:C3:86:BD:0C:BB:8A:74:D8:A4:53:AB:17:62:EA:D7:11:16:DE`.
  - **Back this folder up**; every future update needs it.

### 4.5 Testers: "Item not found" in the Play Store
- **Cause:** the tester's Play account hadn't joined the test, or a different Gmail was active in the Play Store, or a release was too new.
- **Fix:**
  - Add the Gmail to the tester list.
  - Open the **join link** in Chrome with that Gmail → **Accept**.
  - Make the Play Store use the same account.
  - Clear the Play Store cache and wait up to 2 hours.

### 4.6 New version not appearing on the phone
- **Cause:** the app had been installed from an APK file, and Play never updates apps it didn't install.
- **Fix:** uninstall → install from the test link.
- **Rule:** every upload needs a higher `version:` build number in `mobile/pubspec.yaml` (`1.0.0+1` → `1.0.1+2` → …). The **test link never changes**, and new releases replace the old one in the same track (no need to close it).

---

## 5. Google sign-in ("Continue with Google")

This took the longest. In order:

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 1 | Tapping the button did **nothing** | Android reports configuration errors as **"cancelled"**, and the app treated "cancelled" as "the user closed it" and stayed silent | Version **1.0.1** shows the real reason on screen (`mobile/lib/services/push.dart`) |
| 2 | Only some Gmails could sign in | Consent screen in **Testing**: only listed test users allowed | Google Auth Platform → Audience → **Publish app** |
| 3 | "Publish app" greyed out | Branding lacked home page / privacy links | Branding: home `https://santhe.cuitatech.com`, privacy `https://santhe.cuitatech.com/privacy`, authorized domain `cuitatech.com` |
| 4 | "Branding needs verification: home page not registered to you" | Google hadn't yet picked up the **Search Console** domain verification of `cuitatech.com` (TXT record `google-site-verification=…` in Hostinger) | Waited, then **Verify branding → I have fixed the issues** → ✅ verified |
| 5 | **`[16] Account reauth failed`** on every phone/Gmail | The Play-installed app is signed by **Google's app-signing key**, which must be registered as an **Android OAuth client** (package + SHA-1) in the **same project as the Web client** (`raitha-santhe`) | Added Android clients for each signing key (below) |
| 6 | Still `[16]` after adding the current Play key | Play Console showed a **"Previous app signing key"**: the key had been changed ("Quantum-ready"), so apps could be signed with the **original** key too | Downloaded the previous certificate (`deployment_cert.der`), read its SHA-1, and added a third Android client |

**Android OAuth clients registered in `raitha-santhe`** (package `com.cuita.raithasanthe` for all):

| Client | SHA-1 | Used by |
|---|---|---|
| Raitha app | `73:9D:A8:D7:CA:CE:CA:3C:B3:8A:03:1D:2C:4C:31:C3:8E:12:00:06` | debug builds on the dev PC |
| Raitha santhe play | `B8:06:AF:09:CD:C2:35:6E:4A:17:47:3F:27:4E:5F:99:14:97:26:41` | Play app-signing key (current, classical) |
| Play original key | `27:F0:9C:3A:13:D2:CD:C5:82:FE:30:F2:E6:FF:B5:D8:8F:D3:34:99` | Play app-signing key (previous / original) |
| *(add if testing APK files)* | `3B:F0:C3:86:BD:0C:BB:8A:74:D8:A4:53:AB:17:62:EA:D7:11:16:DE` | upload key (APK installed directly) |

Web client (used by app and server): `1073243763886-kjmmvvc21d931nt0c4k9mmbvkrjqfuuh.apps.googleusercontent.com`.

**Checks done along the way, so others don't repeat them:**
- The Firebase project `raitha-santhe-db771` has **no OAuth clients**, so there's no duplicate. Its "Another project contains an OAuth client with this SHA-1" warning is expected and harmless; Firebase is only used for push.
- The server accepts Google tokens: `/api/meta` shows `googleSignIn: true`, and a fake token gets `401`.
- The Android client page showed "Last used: Active", proving the phone reached the right project.

**Rules for the future:**
- **Never click "Change key"** on Play Console → App signing without registering the new SHA-1 as another Android client first.
- After any change: wait 10–15 minutes, then on the phone clear the **Google Play services** cache and restart.
- If `[16]` ever returns, compare the SHA-1s on Play Console → App signing (current **and** previous keys) with the Android clients above.

---

## 6. Decisions taken (and why)

| Decision | Why |
|---|---|
| Same repo, own branch `raitha-santhe` | Keep the code with the other CUITA projects, never mixed with `main` / `cuita-demo` |
| Run on the existing `cuita-demo-server` (port 3100) | No extra VM cost; fully separate from the school demo |
| No OTP for now | Firebase OTP is about ₹6/SMS after 10 free/day; MSG91 is about ₹0.2 but needs TRAI DLT (PAN + GST/Udyam). Revisit when sign-ups grow |
| Voice = recordings, not speech-to-text | Must work on every phone and language |
| Android only (no iOS yet) | iOS needs the Apple Developer account ($99/yr) and a Mac or Codemagic; users are mostly on Android |
| Universal APK | One file for every phone; the Play Store uses the `.aab` anyway |
