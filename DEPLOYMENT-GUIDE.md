# CUITA Tech Solutions Website: Deployment Guide (GCP VM)

This guide covers how the company website is hosted, how to update it, and how to fix it. It was written from the real setup done on 7 Dec 2026.

---

## 0. Quick facts

| Item | Value |
|---|---|
| Website | **https://www.cuitatech.com** (`cuitatech.com` and `http://` redirect here) |
| Type | Static website (Astro 5 + Tailwind CSS 4). No database, no app server. |
| Code on PC | `C:\Users\DELL\Desktop\cuita-website` |
| GitHub repo (private) | `https://github.com/cuitavlmb/cuita-website`, branch **`main`** |
| Cloud | Google Cloud, Compute Engine. It shares the **same VM as the Jnana Dweepa school app**. |
| VM | `cutia-test-server`, zone `asia-south1-a` (Mumbai), static IP **`34.14.147.152`** |
| VM Linux user | `cutia5655` |
| Code on VM | `/build/cuita-website` |
| Live website files | `/var/www/cuita` (copied from the build output `dist/`) |
| nginx site file | `/etc/nginx/sites-available/cuita` (copied from `deploy/nginx-cuita.conf`) |
| HTTPS certificate | Let's Encrypt, certbot name **`cuita`**, `/etc/letsencrypt/live/cuita/`. It renews automatically. |
| Domain / DNS | `cuitatech.com`, managed at **Hostinger** |
| Contact form | Web3Forms. Messages are emailed to **connect@cuitatech.com**. The key is in `src/data/site.ts`. |
| Company email | Hostinger mail (MX records `mx1/mx2.hostinger.com`). **Never delete these DNS records.** |

**How traffic flows:**
1. A browser requests `www.cuitatech.com`.
2. DNS sends it to `34.14.147.152`.
3. nginx picks the `cuita` site because the name matches.
4. nginx serves the files in `/var/www/cuita`.

The school app's nginx files (`school`, `school-https`) are separate and are **never edited** for the website. The website's nginx blocks only match the cuitatech.com names. Everything else still goes to the school app as before.

---

## 1. Project files (in the repo)

| File | What it is |
|---|---|
| `src/data/site.ts` | **All company details**: name, phone, email, address, Udyam number, WhatsApp, services text, social links, Web3Forms key |
| `src/pages/` | The pages: home, services, about, contact, privacy, terms, 404 |
| `src/components/` | Header, footer, buttons, WhatsApp button, etc. |
| `src/styles/global.css` | Brand colours (taken from the logo) |
| `public/` | Logo, favicon, icons, social share image |
| `brand-src/` | Original logo, plus scripts that rebuild the logo and share-image files |
| `deploy/deploy.sh` | **Update script** (run on the VM): pull, build, publish |
| `deploy/first-setup.sh` | One-time setup: nginx site + HTTPS certificate (**already done**) |
| `deploy/nginx-cuita.conf` | The nginx settings for the website |
| `deploy/nginx-cuita-http.conf` | Temporary http-only settings, used only while getting the first certificate |
| `deploy/setup-auto-deploy.sh` | Optional: lets GitHub update the site automatically on every push |
| `.github/workflows/deploy.yml` | The GitHub Actions auto-deploy. It skips itself until the secrets are added. |

---

## 2. Run and edit on the PC

```bash
cd C:\Users\DELL\Desktop\cuita-website
npm install          # first time only
npm run dev          # open http://localhost:4321  (changes show instantly)
npm run build        # check that the site builds with no errors
```

- To change text, phone, email or services, edit `src/data/site.ts`.
- To change the logo:
  1. Replace `brand-src/logo-original.png`.
  2. Run `node brand-src/make-logo.cjs`, then `node brand-src/make-og.cjs`.

---

## 3. Update the live website (normal routine)

**On the PC:**
```bash
git add -A
git commit -m "Describe the change"
git push
```

**On the VM** (browser SSH window):
```bash
cd /build/cuita-website && bash deploy/deploy.sh
```
The script pulls the latest code, installs packages, builds, copies the result to `/var/www/cuita`, and checks the site. The last line should say `https://www.cuitatech.com answered: 200`.

No nginx reload is needed for content updates. The new files are served at once.

> If auto-deploy is set up (section 6), the VM step happens by itself after `git push`.

---

## 4. First-time setup (already done, kept for reference)

### 4.1 DNS at Hostinger
Hostinger → Domains → cuitatech.com → DNS / Nameservers:

| Type | Name | Value |
|---|---|---|
| A | `@` | `34.14.147.152` |
| CNAME | `www` | `cuitatech.com` |
| MX / TXT | (email) | **leave as they are** |

Check from any PC: `nslookup www.cuitatech.com` should return `34.14.147.152`.

### 4.2 GitHub access for the VM
The VM downloads code with the **cuitavlmb** fine-grained token, the same one used for the school repo. That token must have **Contents: Read-only** access to both `Vibava-school-application` and **`cuita-website`**. Git on the VM remembers it (`credential.helper store`).

When the token expires:
1. Make a new one on the cuitavlmb account, with the same two repos.
2. On the VM, the next `git pull` asks for it. The username is `cuitavlmb` and the password is the token.

### 4.3 Install on the VM
```bash
sudo mkdir -p /build/cuita-website && sudo chown $USER:$USER /build/cuita-website
git clone https://github.com/cuitavlmb/cuita-website.git /build/cuita-website
cd /build/cuita-website && bash deploy/first-setup.sh
```
`first-setup.sh` does the following:
1. Builds and publishes the site.
2. Enables a temporary http-only nginx site.
3. Gets the certificate:
   `certbot certonly --webroot -w /var/www/certbot --cert-name cuita -d cuitatech.com -d www.cuitatech.com --deploy-hook "systemctl reload nginx"`
4. Switches to the full HTTPS settings.
5. Prints the checks.

If any nginx test fails, it removes or reverts only the website's file. The school app is never affected.

Result on 7 Dec 2026:
```
https://www.cuitatech.com/            -> 200
https://cuitatech.com/                -> 301 https://www.cuitatech.com/
http://cuitatech.com/                 -> 301 https://www.cuitatech.com/
http://www.cuitatech.com/             -> 301 https://www.cuitatech.com/
https://www.cuitatech.com/contact     -> 200
https://www.cuitatech.com/no-such-page-> 404
school app parent-login, copy 3000, copy 3001 -> 200
```
nginx prints `"listen ... http2" directive is deprecated` warnings. They are harmless, and the school app's files print the same ones.

---

## 5. Health checks

On the VM:
```bash
curl -s -o /dev/null -w "%{http_code}\n" https://www.cuitatech.com/            # 200
sudo certbot certificates | grep -A3 "Certificate Name: cuita"                    # expiry date in the future
sudo certbot renew --dry-run 2>&1 | tail -3                                       # all simulated renewals succeeded
sudo nginx -t                                                                     # syntax is ok
```
The certificate renews automatically with the same certbot timer as the school certificates. After a renewal, nginx is reloaded by the `--deploy-hook`.

---

## 6. Optional: auto-deploy on every `git push`

Once this is set up, `git push` updates the live site in about 2 minutes, with no SSH needed.
1. On the VM:
   ```bash
   cd /build/cuita-website && bash deploy/setup-auto-deploy.sh
   ```
   This creates a key that can **only** run `deploy/deploy.sh`: no shell, no forwarding. It then prints 3 values.
2. GitHub → `cuitavlmb/cuita-website` → Settings → Secrets and variables → Actions → **New repository secret**. Add:
   - `VM_USER`
   - `VM_KNOWN_HOSTS`
   - `VM_SSH_KEY` (all lines, including BEGIN and END)

   **Never paste `VM_SSH_KEY` anywhere else.**
3. Test it: GitHub → **Actions** → **Deploy to VM** → **Run workflow**. A green tick means it works.

What each run does:
1. Test-builds the site on GitHub. If that fails, it stops, and the live site is not touched.
2. Runs `deploy.sh` on the VM.
3. Checks that `https://www.cuitatech.com` returns 200.

**Turn auto-deploy off:** on the VM, delete the line containing `cuita-github-deploy` from `~/.ssh/authorized_keys`.

---

## 7. Troubleshooting

| Problem | Likely cause | Fix |
|---|---|---|
| `git pull` / clone: authentication failed | Token expired, or it doesn't include `cuita-website` | Edit or create the cuitavlmb fine-grained token (section 4.2) |
| `deploy.sh` fails at `npm ci` / build | Code error in the latest push | Run `npm run build` on the PC, fix it, push again. The live site keeps the last good version. |
| `www.cuitatech.com` opens the **school** site | The `cuita` nginx site is not enabled | `ls /etc/nginx/sites-enabled/` should list `cuita`. If not: `sudo ln -sf /etc/nginx/sites-available/cuita /etc/nginx/sites-enabled/cuita && sudo nginx -t && sudo systemctl reload nginx` |
| Browser says "not secure" / certificate error | The certificate is missing or expired | `sudo certbot certificates`; `sudo certbot renew`; check that DNS still points to `34.14.147.152` |
| The site doesn't load at all | DNS changed, or the VM is stopped | `nslookup cuitatech.com` should return 34.14.147.152. Check that the VM is running in the GCP console. |
| Contact form shows an error | Web3Forms key or domain setting | Check `web3formsKey` in `src/data/site.ts`. In the Web3Forms dashboard, the allowed domain should include `cuitatech.com`. |
| Contact form says sent, but there is no email | Spam folder, or a mailbox issue | Check Spam at connect@cuitatech.com. Check the Web3Forms dashboard for submissions. |
| Emails to connect@cuitatech.com stopped | MX records changed at Hostinger | Restore MX `mx1.hostinger.com` (5) and `mx2.hostinger.com` (10) |
| Auto-deploy run fails at "Deploy on VM" | A secret is wrong, or the key line was removed | Re-run `setup-auto-deploy.sh` and update the 3 secrets |

---

## 8. Undo (remove the website from the VM)

This does not touch the school app.
```bash
sudo rm -f /etc/nginx/sites-enabled/cuita
sudo nginx -t && sudo systemctl reload nginx
# optional full cleanup:
# sudo certbot delete --cert-name cuita
# sudo rm -rf /var/www/cuita /etc/nginx/sites-available/cuita /build/cuita-website
```
After this, `cuitatech.com` falls back to the school app's catch-all redirect, until DNS is pointed elsewhere.
