# CUITA School: setting up the new Google Cloud server (VM)

Day-to-day running (updates, logins, backups, troubleshooting): see **[DEPLOYMENT-GUIDE.md](DEPLOYMENT-GUIDE.md)**.

A **new, separate** VM for CUITA School. It shares nothing with any other school's server: its own machine, IP, database, logins and domain.

## Names used on this server

| Item | Value |
|---|---|
| VM | `cuita-demo-server`, zone `us-central1-f`, **e2-small**, Debian 13, 15 GB disk, static IP `34.45.239.162` (`cuita-ip`) |
| Code folder | `/build/CUITA/app` (folders `web` and `mobile`) |
| Database (live) | `/var/lib/cuita/school.db` |
| Videos, voice notes, gallery | `/var/lib/cuita/media` |
| Uploaded photos | `/build/CUITA/app/web/public/images/uploads` |
| Private settings | `/etc/cuita.env` |
| App copies | services `cuita@3000` and `cuita@3001` (never open these ports) |
| Update command | `update-cuita` |
| Domain | to be decided (placeholder `cuitaschool.com`) |
| Code | GitHub `cuitavlmb/cuita-website`, branch **`cuita-demo`** (`main` there is the company website) |

---

## 1. Create the VM (Google Cloud console)

1. https://console.cloud.google.com → choose or create a project and make sure **billing** is linked.
2. **Compute Engine → VM instances → Create instance**:
   - Name `cuita-demo-server`, zone `us-central1-f` (for real school use in India, asia-south1 Mumbai is faster);
   - Machine **e2-small**;
   - Boot disk: **Debian 13** (or Ubuntu 24.04 LTS), x86/64 (not arm64), Balanced, 15–20 GB;
   - Tick **Allow HTTP traffic** and **Allow HTTPS traffic** → **Create**.
3. **Static IP:** VM → Edit → Network interfaces → nic0 → External IPv4 address → **Reserve static external IP address** (`cuita-ip`), Done, Save. Or VPC network → IP addresses → **Reserve external** (Regional, the VM's region, attached to the VM). Ours: `34.45.239.162`; called `<IP>` below.
4. **Firewall** (VPC network → Firewall):
   - keep `tcp:22`, `tcp:80` and `tcp:443`;
   - a rule allowing `tcp:0-65535` must have source `10.128.0.0/9` only;
   - **never open 3000/3001.**

## 2. Server setup (one time): paste in the VM's browser SSH window

```bash
# tools (on Debian, nginx lives in /usr/sbin: check it with "sudo nginx -v")
sudo apt update && sudo apt upgrade -y
sudo apt install -y build-essential python3 git curl unzip sqlite3 nginx

# swap (the build needs it on 2 GB)
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Node 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v          # expect v20.x

# git
git config --global user.name "CUITA"
git config --global user.email "cuita.vlmb@gmail.com"
git config --global credential.helper store

# folders
sudo mkdir -p /build/CUITA /var/lib/cuita/media
sudo chown -R $USER:$USER /build /var/lib/cuita
```

## 3. The code (repo `cuitavlmb/cuita-website`, branch **`cuita-demo`**)

The repo's `main` branch is the CUITA company website (cuitatech.com). The school app is only on the **`cuita-demo`** branch, so always clone and pull that branch.

1. GitHub → Settings → Developer settings → **Fine-grained token**: only the `cuita-website` repository, **Contents: Read-only**. Copy the token; don't share it.
2. On the VM:
   ```bash
   cd /build/CUITA
   git clone -b cuita-demo https://github.com/cuitavlmb/cuita-website.git app      # username cuitavlmb, password = the token
   ls /build/CUITA/app          # expect: mobile  web  VM-SETUP.md
   ```

## 4. The school's data (not in git: upload it)

**On the PC (Git Bash):** make the three files.
```bash
cd /c/Users/DELL/Desktop/Gnanaweepa/cuita-school/web
sqlite3 data/school.db ".backup 'cuita-school.db'"
tar -czf cuita-uploads.tar.gz -C public/images uploads
tar -czf cuita-media.tar.gz -C data media
```

**On the VM:** SSH window → gear icon → **Upload file**, for each of the 3 files. Then:
```bash
mv ~/cuita-school.db /var/lib/cuita/school.db
sqlite3 /var/lib/cuita/school.db "select count(*) from students; select name from schools;"   # expect the count, and CUITA School
mkdir -p /build/CUITA/app/web/public/images && tar -xzf ~/cuita-uploads.tar.gz -C /build/CUITA/app/web/public/images
tar -xzf ~/cuita-media.tar.gz -C /var/lib/cuita
rm ~/cuita-uploads.tar.gz ~/cuita-media.tar.gz
```

## 5. Login settings and build

```bash
cd /build/CUITA/app/web
npm ci              # 5-10 minutes
mkdir -p data       # the build opens a database here (the live one is /var/lib/cuita/school.db)
npm run build       # must end with the route list, no red errors

# super admin login: choose a strong password (use "node", not "npm run")
node scripts/make-admin-hash.mjs "ChooseAStrongPassword" | sudo tee /etc/cuita.env >/dev/null
echo 'MEDIA_DIR=/var/lib/cuita/media' | sudo tee -a /etc/cuita.env >/dev/null
sudo chmod 600 /etc/cuita.env
sudo cat /etc/cuita.env | cut -c1-30     # expect AUTH_SECRET=, SUPERADMIN_USER=, SUPERADMIN_HASH_B64=, MEDIA_DIR=
```
The copied database also brings the copied staff, teacher and parent logins.

## 6. Run two app copies as services

```bash
sudo tee /etc/systemd/system/cuita@.service >/dev/null <<EOF
[Unit]
Description=CUITA School app on port %i
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=/build/CUITA/app/web
Environment=NODE_ENV=production
Environment=SQLITE_DB_PATH=/var/lib/cuita/school.db
EnvironmentFile=/etc/cuita.env
ExecStart=/usr/bin/npx next start -H 127.0.0.1 -p %i
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now cuita@3000
sleep 10 && curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3000/parent-login    # expect 200
sudo systemctl enable --now cuita@3001
sleep 8 && curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3001/parent-login     # expect 200
```

## 7. nginx (the public website on port 80)

```bash
sudo mkdir -p /var/cache/nginx/cuita
sudo tee /etc/nginx/sites-available/cuita >/dev/null <<'EOF'
upstream cuita_app {
  hash $remote_addr consistent;
  server 127.0.0.1:3000 max_fails=2 fail_timeout=10s;
  server 127.0.0.1:3001 max_fails=2 fail_timeout=10s;
  keepalive 32;
}
proxy_cache_path /var/cache/nginx/cuita levels=1:2 keys_zone=cuita:10m max_size=100m inactive=10m;

server {
  listen 80 default_server;
  server_name _;
  client_max_body_size 70m;              # videos are up to 60 MB
  proxy_http_version 1.1;
  proxy_set_header Connection "";
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_read_timeout 120s;
  proxy_request_buffering off;           # big uploads stream straight to the app
  proxy_next_upstream error timeout http_502 http_503;
  gzip on;
  gzip_types text/plain text/css application/json application/javascript image/svg+xml;

  location /_next/static/ { alias /build/CUITA/app/web/.next/static/; expires 365d; add_header Cache-Control "public, immutable"; }
  location /images/       { alias /build/CUITA/app/web/public/images/; expires 7d; }
  location = /api/content/website-content {
    proxy_cache cuita; proxy_cache_valid 200 5s; proxy_cache_lock on;
    proxy_ignore_headers Cache-Control Expires Set-Cookie;
    add_header X-Cache $upstream_cache_status;
    proxy_pass http://cuita_app;
  }
  location / { proxy_pass http://cuita_app; }
}
EOF
sudo ln -sf /etc/nginx/sites-available/cuita /etc/nginx/sites-enabled/cuita
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1/parent-login     # expect 200
```
Open `http://<IP>` in a browser (Ctrl+F5). The home page should show CUITA School with the placeholder logo and banners.

## 8. The update command (one time)

```bash
sudo tee /usr/local/bin/update-cuita >/dev/null <<'EOF'
#!/bin/bash
# Updates CUITA School from GitHub without taking the site down. The database is only backed up, never replaced.
set -e
cp /var/lib/cuita/school.db /var/lib/cuita/school.db.bak-$(date +%F-%H%M)
sudo systemctl stop cuita@3001
cd /build/CUITA/app && git pull origin cuita-demo
cd web && npm ci && npm run build
sudo systemctl restart cuita@3000
for i in $(seq 1 30); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/parent-login)" = "200" ] && break; sleep 3; done
sudo systemctl start cuita@3001
sleep 8
echo "copy 3000 -> $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/parent-login)  (expect 200)"
echo "copy 3001 -> $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3001/parent-login)  (expect 200)"
EOF
sudo chmod +x /usr/local/bin/update-cuita
```
Later updates: push from the PC, then run `update-cuita` on the VM.

## 9. Domain and HTTPS (when CUITA's domain is bought)

1. At the domain seller: an **A record** for `@` (and `www`) pointing to `<IP>`. Wait until `nslookup yourdomain` shows the IP.
2. On the VM:
   ```bash
   sudo apt install -y certbot python3-certbot-nginx
   sudo sed -i 's/server_name _;/server_name yourdomain www.yourdomain;/' /etc/nginx/sites-available/cuita
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d yourdomain -d www.yourdomain --redirect -m cuita.vlmb@gmail.com --agree-tos -n
   echo 'COOKIE_SECURE=true' | sudo tee -a /etc/cuita.env >/dev/null && sudo systemctl restart cuita@3000 cuita@3001
   ```
3. Build the CUITA phone app with that address: `.\scripts\build-apk.ps1 -Server https://yourdomain`. It also needs CUITA's own Firebase file and signing key first.

## 10. Backups (set up in the first week)

```bash
# every night at 1:30: database + photos, keep 14 days
( crontab -l 2>/dev/null; echo '30 1 * * * sqlite3 /var/lib/cuita/school.db ".backup /var/lib/cuita/backup-$(date +\%F).db" && find /var/lib/cuita -name "backup-*.db" -mtime +14 -delete' ) | crontab -
```
Also: Compute Engine → **Snapshots → Create snapshot schedule** (daily, keep 7) for the VM's disk. Download a backup to the PC once a month.

## 11. Push notifications (later)

1. Create a Firebase project for CUITA, then add an Android app with the package `com.cuita.school`. Put its `google-services.json` in `mobile/android/app/`.
2. Project settings → Service accounts → **Generate new private key**. On the PC, turn the key into one line:
   `node -e "console.log('FCM_SERVICE_ACCOUNT_B64='+Buffer.from(require('fs').readFileSync('key.json')).toString('base64'))"`
3. Add that line to `/etc/cuita.env` on the VM, then `sudo systemctl restart cuita@3000 cuita@3001`.

Until then the website works fully. Only the instant phone pop-ups are missing; the bell list still works.

## Quick checks

```bash
systemctl status 'cuita@*' --no-pager | grep -E "cuita@|Active"     # both active (running)
free -h | head -2                                                     # available memory above ~300 MB
journalctl -u cuita@3000 -n 50 --no-pager                             # recent app messages
ls -lh /var/lib/cuita/                                                # database and backups
```
