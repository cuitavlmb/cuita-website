# CUITA School — Deployment Guide (GCP VM)

How the CUITA School demo (website + phone app) is hosted, updated and looked after.
First-time server setup, step by step: [VM-SETUP.md](VM-SETUP.md).

## 0. Quick facts

| Item | Value |
|---|---|
| Website | **http://34.45.239.162** (no domain/https yet). Logins: `/super-admin-login`, `/admin-login`, `/teacher-login`, `/parent-login` |
| Cloud | Google Cloud, project **CUITA-test**, Compute Engine |
| VM | `cuita-demo-server`, zone **us-central1-f**, **e2-small** (2 vCPU shared, 2 GB RAM), **Debian 13**, 15 GB disk |
| External IP | `34.45.239.162` — **static** (`cuita-ip`) |
| Linux user | `cutia5655` |
| Code on VM | `/build/CUITA/app` (folders `web`, `mobile`) |
| Database (live) | `/var/lib/cuita/school.db` |
| Videos, voice notes, gallery | `/var/lib/cuita/media` |
| Uploaded photos | `/build/CUITA/app/web/public/images/uploads` |
| Private settings | `/etc/cuita.env` (AUTH_SECRET, SUPERADMIN_USER, SUPERADMIN_HASH_B64, MEDIA_DIR, FCM_SERVICE_ACCOUNT_B64) |
| App copies | services **`cuita@3000`** and **`cuita@3001`** (never open these ports) |
| Web server | nginx site `/etc/nginx/sites-available/cuita` (port 80 → the two copies) |
| Update command | **`update-cuita`** |
| GitHub | `cuitavlmb/cuita-website`, branch **`cuita-demo`** — ⚠️ `main` there is the CUITA **company website** (cuitatech.com): never push the school app to `main` |
| Firebase | project **`cuita-school`**, Android app `com.cuita.school` |
| Phone app | **CUITA School**, id `com.cuita.school`, version 1.0.0 (build 1) |

This server shares nothing with any other school's server (own VM, IP, database, logins, Firebase, signing key).

**Traffic:** browser/phone → `34.45.239.162:80` → nginx → copy `127.0.0.1:3000` or `:3001` → the same SQLite file (WAL; the copies wait for each other's writes).

---

## 1. Update the website (after code is pushed)

On the PC: commit and push to `cuita-demo`:
```bash
cd /c/Users/DELL/Desktop/Gnanaweepa/cuita-school
git add <changed files>
git commit -m "what changed"
git push origin cuita-demo
```
On the VM (SSH window):
```bash
update-cuita
```
10–20 minutes; the site stays up. It backs up the database (`/var/lib/cuita/school.db.bak-<date>`), pulls `cuita-demo`, runs `npm ci` + `npm run build`, restarts copy 3000 (it adds any new database tables/columns), then copy 3001. Both checks at the end must say **200**. The database is never replaced.

**Rollback**
```bash
sudo systemctl stop cuita@3000 cuita@3001
cp /var/lib/cuita/school.db.bak-<date-time> /var/lib/cuita/school.db
cd /build/CUITA/app && git checkout <previous-commit> && cd web && mkdir -p data && npm ci && npm run build
sudo systemctl start cuita@3000 && sleep 10 && sudo systemctl start cuita@3001
```

`update-cuita` itself (re-create it if missing) is in [VM-SETUP.md](VM-SETUP.md) §8.

## 2. Logins

- **Super admin:** user `superadmin`, password set with:
  ```bash
  cd /build/CUITA/app/web
  node scripts/make-admin-hash.mjs "NewStrongPassword"      # prints 3 lines: AUTH_SECRET, SUPERADMIN_USER, SUPERADMIN_HASH_B64
  sudo nano /etc/cuita.env                                   # replace those 3 lines, keep MEDIA_DIR and FCM_SERVICE_ACCOUNT_B64
  sudo systemctl restart cuita@3000 cuita@3001
  ```
- **A login saved in the database wins.** After "Change Username/Password" in the super admin menu, the database (`superadmin_account`) is used and `/etc/cuita.env` is ignored. Forgot it?
  ```bash
  sqlite3 /var/lib/cuita/school.db "delete from superadmin_account;"
  sudo systemctl restart cuita@3000 cuita@3001
  ```
  (This is also why the copied data first refused the new password.)
- Accountant, teacher, parent and content-manager logins live in the database (they came with the copied data): reset them from the super admin screens.
- Changing `AUTH_SECRET` logs everybody out.

## 3. Push notifications (Firebase project `cuita-school`)

- The phone app uses `mobile/android/app/google-services.json` (Android app `com.cuita.school`; not secret, kept out of git).
- The server sends with the service-account key, stored as one line `FCM_SERVICE_ACCOUNT_B64=...` in `/etc/cuita.env`.
  New key: Firebase → Project settings → Service accounts → Generate new private key → on the PC
  `node -e "console.log('FCM_SERVICE_ACCOUNT_B64='+Buffer.from(require('fs').readFileSync('key.json')).toString('base64'))"`
  → replace that line on the VM → `sudo systemctl restart cuita@3000 cuita@3001`. Delete the old key in Firebase.
- ⚠️ The current key's text was shown in a chat once: replace it before real use.
- Without the line nothing breaks; only the instant phone pop-ups are missing (the bell list still works).

## 4. Phone app (build on the PC)

```powershell
cd C:\Users\DELL\Desktop\Gnanaweepa\cuita-school\mobile
flutter build apk --release --dart-define=API_BASE_URL=http://34.45.239.162
copy build\app\outputs\flutter-apk\app-release.apk release\CuitaSchool-<version>.apk
```
(`.\scripts\build-apk.ps1` builds the same plus the smaller 32/64-bit APKs and the Play Store `.aab`.)

- **Signing key:** `mobile/android/app/cuita-upload-keystore.jks` + `mobile/android/key.properties` (password inside). **Back up both** (USB / Drive). Every update must be signed with them; they are never in git.
- **Version:** raise `version:` in `mobile/pubspec.yaml` before each release (e.g. `1.0.0+1` → `1.0.1+2`); the number after `+` must always go up.
- **http:** Android blocks plain `http://` by default. `res/xml/network_security_config.xml` allows it **only** for `34.45.239.162`. When a domain with https exists: build with `API_BASE_URL=https://<domain>` and remove that exception.
- **Play Store:** needs an https domain first (§6). Then upload the `.aab`; a personal developer account needs a closed test with 12+ testers for 14 days before production.

## 5. Backups (the database is the school's data)

Any time, on the VM:
```bash
sqlite3 /var/lib/cuita/school.db ".backup '/var/lib/cuita/backup-$(date +%F).db'"
tar -czf ~/cuita-uploads-$(date +%F).tar.gz -C /build/CUITA/app/web/public/images uploads
tar -czf ~/cuita-media-$(date +%F).tar.gz -C /var/lib/cuita media
```
Download them (SSH window → gear → Download file). A copy only on the same VM is not a backup.

Nightly database copy, kept 14 days (one time):
```bash
( crontab -l 2>/dev/null; echo '30 1 * * * sqlite3 /var/lib/cuita/school.db ".backup /var/lib/cuita/backup-$(date +\%F).db" && find /var/lib/cuita -name "backup-*.db" -mtime +14 -delete' ) | crontab -
```
The VM disk also has the snapshot schedule `default-schedule-1`.

## 6. Domain + HTTPS (when CUITA's domain is bought)

1. DNS at the domain seller: **A** records `@` and `www` → `34.45.239.162`. Wait until `nslookup <domain>` shows it.
2. On the VM (Debian: certbot from apt):
   ```bash
   sudo apt install -y certbot python3-certbot-nginx
   sudo sed -i 's/server_name _;/server_name <domain> www.<domain>;/' /etc/nginx/sites-available/cuita
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d <domain> -d www.<domain> --redirect -m cuita.vlmb@gmail.com --agree-tos -n
   echo 'COOKIE_SECURE=true' | sudo tee -a /etc/cuita.env >/dev/null && sudo systemctl restart cuita@3000 cuita@3001
   ```
3. Rebuild the app with `API_BASE_URL=https://<domain>` (§4).

## 7. Health checks

```bash
systemctl status 'cuita@*' --no-pager | grep -E "cuita@|Active"        # both active (running)
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1/parent-login   # 200
free -h | head -2                                                        # available memory above ~300 MB
df -h /                                                                  # disk space
journalctl -u cuita@3000 -n 50 --no-pager                                # recent app messages
ls -lh /var/lib/cuita/                                                   # database, backups
```
Restart the app: `sudo systemctl restart cuita@3000 cuita@3001`. Restart nginx: `sudo systemctl reload nginx`.
Both services start by themselves after a VM reboot.

## 8. Troubleshooting (things that actually happened)

| Problem | Cause / fix |
|---|---|
| Build: `Cannot open database because the directory does not exist` | `web/data` missing in a fresh clone. `mkdir -p /build/CUITA/app/web/data` and build again (fixed in git since; `update-cuita` also creates it). |
| `nginx: command not found` | On Debian nginx is in `/usr/sbin`: use `sudo nginx -v`. |
| Site gave **404** through nginx right after setup | The `cuita` site was not enabled yet. `ls /etc/nginx/sites-enabled/` must show only `cuita`; then `sudo nginx -t && sudo systemctl reload nginx`. |
| "Invalid username or password" for super admin with the new password | A login saved in the database wins over `/etc/cuita.env` (§2): delete it from `superadmin_account`. |
| Upload through the SSH window's "Upload file" did not arrive | Files went nowhere (`ls -lh ~` empty). The data was sent through the `cuita-demo` branch instead (`deploy-data/`). |
| Website does not open from outside | VM → Edit → tick **Allow HTTP traffic** (and HTTPS), Save. Network tags must show `http-server`. |
| Phone app cannot reach the server | Check the app was built for `http://34.45.239.162` and the http exception (§4) is in the build. |
| Build runs out of memory | Swap must be on: `free -h` shows `Swap: 2.0Gi`. |
| The VM's IP changed | It must be static: VPC network → IP addresses → `cuita-ip` type **Static**, in use by `cuita-demo-server`. |

## 9. Good to know

- `deploy-data/` in the `cuita-demo` branch holds the first copy of the school data (database, photos, media). It contains personal data: keep the repo **private**; it can be removed from the branch once the server is set up.
- Stay on **e2-small** with two app copies; do not add a third copy on 2 GB RAM.
- Zone us-central1 is far from India (pages ~0.25 s slower). For real school use, a new VM in `asia-south1` (Mumbai) is better.
- Placeholders still to fill in (Content Manager / `web/src/config/school.config.ts`): address, taluk/district, leaders, logo/photos, students/faculty numbers, UPI, domain.
