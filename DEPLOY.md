# Deploy Raitha Santhe on cuita-demo-server

The farmer app runs **next to** the CUITA School demo on the same VM, fully separate from it:

| | CUITA School demo (don't touch) | Raitha Santhe (new) |
|---|---|---|
| Code | `/build/CUITA/app` (branch `cuita-demo`) | `/build/raitha/app` (branch `raitha-santhe`) |
| Data | `/var/lib/cuita` | `/var/lib/raitha` (farm.db + uploads) |
| Settings | `/etc/cuita.env` | `/etc/raitha.env` |
| Service | `cuita@3000`, `cuita@3001` | `raitha` on port **3100** |
| nginx site | `cuita` (`server_name _`) | `raitha` (`server_name santhe.cuitatech.com`) |
| Update command | `update-cuita` | `update-raitha` |

VM: `cuita-demo-server`, zone `us-central1-f`, IP **34.45.239.162**.

## 0. DNS (Hostinger) — do this first
hPanel → Domains → cuitatech.com → DNS records → **Add record**: Type **A**, Name **santhe**, Points to **34.45.239.162**, TTL 3600. Leave the existing records alone (MX, www, @).

Check from your PC after 5–30 minutes with `nslookup santhe.cuitatech.com`. It should show 34.45.239.162.

## 1. Open the VM
Google Cloud console → Compute Engine → VM instances → **SSH** next to `cuita-demo-server`. Paste each block below and wait for it to finish before pasting the next.

## 2. Get the code and build it
```bash
sudo mkdir -p /build/raitha /var/lib/raitha && sudo chown -R $USER:$USER /build/raitha /var/lib/raitha
git clone -b raitha-santhe --single-branch https://github.com/cuitavlmb/cuita-website.git /build/raitha/app
cd /build/raitha/app/web && npm ci && npm run build
```
- If git asks for a username and password, use `cuitavlmb` and a GitHub **Personal Access Token**, the same as for the school app.
- The build takes 3–6 minutes. It should end with a list of routes and no "Error".

## 3. Settings file
Replace `PASTE_DATA_GOV_KEY` with the data.gov.in key **before** pressing Enter:
```bash
sudo tee /etc/raitha.env > /dev/null <<'EOF'
NODE_ENV=production
DATA_DIR=/var/lib/raitha
DATA_GOV_API_KEY=PASTE_DATA_GOV_KEY
GOOGLE_CLIENT_IDS=1073243763886-kjmmvvc21d931nt0c4k9mmbvkrjqfuuh.apps.googleusercontent.com,1073243763886-2dmub0gop3jjt7e4g9l2j1ofllr79ehf.apps.googleusercontent.com
HELPLINE_PHONE=
EOF
sudo chmod 600 /etc/raitha.env
sudo grep -c "=" /etc/raitha.env      # expect 6
```
`HELPLINE_PHONE` is optional. Add a number later to show "Call helpline" in the app.

## 4. Admin login for the web panel
Choose your own password (8+ characters):
```bash
cd /build/raitha/app/web && DATA_DIR=/var/lib/raitha npm run make-admin -- admin ChooseAStrongPassword
```
Expect: `Admin 'admin' is ready.`

## 5. Run it as a service (starts again after every reboot)
```bash
sudo tee /etc/systemd/system/raitha.service > /dev/null <<EOF
[Unit]
Description=Raitha Santhe farmers market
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
sleep 12 && curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3100/api/meta     # expect 200
```

## 6. nginx site for santhe.cuitatech.com
```bash
sudo tee /etc/nginx/sites-available/raitha > /dev/null <<'EOF'
server {
  listen 80;
  server_name santhe.cuitatech.com;
  client_max_body_size 70m;          # post videos up to 60 MB
  location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;         # the first price sync takes about 1.5 minutes
  }
}
EOF
sudo ln -sf /etc/nginx/sites-available/raitha /etc/nginx/sites-enabled/raitha
sudo nginx -t && sudo systemctl reload nginx
curl -s -o /dev/null -w "%{http_code}\n" -H "Host: santhe.cuitatech.com" http://127.0.0.1/api/meta   # expect 200 (farmer app)
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1/parent-login                              # expect 200 (school demo unchanged)
```

## 7. HTTPS (only after step 0's nslookup shows the IP)
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d santhe.cuitatech.com --redirect -m cuita.vlmb@gmail.com --agree-tos -n
```
Expect: `Successfully deployed certificate`. Then open **https://santhe.cuitatech.com/admin** in your browser.

## 8. First price sync
In the admin panel: **Mandi prices → Fetch prices now**. The first one fills the last 30 days and takes about 1.5 minutes. Expect a message like "21728 records for 30 day(s) … saved". After that the server refreshes prices by itself every 4 hours.

## 9. Update command (for later changes)
```bash
sudo tee /usr/local/bin/update-raitha > /dev/null <<'EOF'
#!/bin/bash
set -e
cd /build/raitha/app && git pull origin raitha-santhe
cd web && npm ci && npm run build
sudo systemctl restart raitha
for i in $(seq 1 30); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/api/meta)" = "200" ] && break; sleep 2; done
echo "raitha -> $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/api/meta)  (expect 200)"
EOF
sudo chmod +x /usr/local/bin/update-raitha
```
From then on: once a change is pushed from the PC, run `update-raitha` on the VM.

## 10. Backups
All the farmer app's data is in `/var/lib/raitha`. To copy it out now and then:
```bash
sudo tar czf ~/raitha-backup-$(date +%F).tgz -C /var/lib raitha && ls -lh ~/raitha-backup-*.tgz
```
Then download the file from the SSH window (⚙️ → Download file).

## If something goes wrong
```bash
sudo systemctl status raitha --no-pager          # is it running?
journalctl -u raitha -n 60 --no-pager            # recent messages / errors
sudo nginx -t                                    # nginx config OK?
free -h                                          # memory (the VM has 2 GB + swap)
```
Send a screenshot of the output and it can be fixed from there.
