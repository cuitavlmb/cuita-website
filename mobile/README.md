# CUITA — Parent mobile app (Flutter, Android)

Parent-only app that mirrors the web parent portal. It uses the **same database**
as the website by calling the same Next.js server (`../web`) through its
`/api/mobile/*` routes. Every route except login and school info needs a login token.

## Screens
Get Started (first launch) → School Details → Login → Select Child (if siblings) →
Dashboard with drawer: Dashboard · Fee Details · Academics · Transport ·
Events & Photos · Remarks & Complaints · Leaves · Change Password · Logout.

## Run (development)
1. Start the web server so phones on your Wi-Fi can reach it:
   ```
   cd ../web
   npm run dev -- -H 0.0.0.0
   ```
2. Run the app, pointing it at the server:
   - Android emulator: `flutter run` (defaults to `http://10.0.2.2:3000`, the emulator's alias for your PC)
   - Real phone on the same Wi-Fi: `flutter run --dart-define=API_BASE_URL=http://<your-PC-IP>:3000`

Parents log in with their registered phone number and the same password as the website.

## Release build
```
.\scripts\build-apk.ps1
```
This builds into `release/`:
- `CuitaSchool-<version>.apk`: **send this one to parents and staff.** It works on every phone, 32-bit and 64-bit, with Android 7.0 or newer.
- `CuitaSchool-<version>-64bit.apk` and `-32bit.apk`: smaller files, each for one kind of phone only.

Release builds block plain `http://`. Use an HTTPS server URL (`-Server https://...`; the school's server is the default).

### "App not installed" on a phone
1. **You sent the 64-bit-only file** (`app-arm64-v8a-release.apk` or `-64bit.apk`). Many older and cheaper phones are 32-bit. Send the universal `CuitaSchool-<version>.apk`.
2. **A copy signed with a different key is already on the phone.** This happens with an APK built on another computer, or before release signing was set up. Uninstall the old app once, then install. Updates install normally after that.
3. **The phone runs Android 6 or older** (Settings > About phone > Android version). The app needs Android 7.0 or newer. Those parents can use the parent website, which has the same notifications under the bell.
4. **The version was not raised.** Raise `version:` in `pubspec.yaml` (e.g. `1.0.1+2` to `1.0.2+3`) before every release.

### Release signing (once)
Make a release key and keep the file and passwords safe for good. Losing them means every phone must uninstall and reinstall.
```
keytool -genkey -v -keystore android/app/upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```
Then create `android/key.properties`. It isn't in git.
```
storePassword=...
keyPassword=...
keyAlias=upload
storeFile=upload-keystore.jks
```
Without `key.properties`, the build uses this computer's debug key, and the script warns about it.

### Notifications on a phone
In the app, open the bell, then the **Notifications check** button. It shows whether:
- notifications are allowed;
- the phone is registered with the school (Google Play services);
- battery saver / Autostart is stopping the app (with steps for Xiaomi, Vivo, Oppo, Realme, Samsung).

It also has a **Send a test notification** button.

## Code map
- `lib/config.dart`: server URL (`API_BASE_URL`, required at build time, e.g. `flutter build apk --release --dart-define=API_BASE_URL=https://cuitaschool.com`)
- `lib/config/school_config.dart`: the school's values (defaults); the server's `/api/mobile/config` overrides them
- `lib/api/`: HTTP client (adds the Bearer token) and JSON models
- `lib/state/app_state.dart`: login session, children, selected child
- `lib/screens/`: pre-login screens; `screens/dashboard/` has one file per menu section
- Server side: `../web/src/app/api/mobile/*`, `../web/src/lib/mobileAuth.ts`, `../web/src/lib/feeCalc.ts`
