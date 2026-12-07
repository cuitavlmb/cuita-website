# CUITA Website

Static company website built with Astro + Tailwind CSS.

## Run locally
```
npm install
npm run dev        # http://localhost:4321
npm run build      # output in dist/
npm run preview    # test the production build
```

## Edit content
- **All company details, services, process, industries:** `src/data/site.ts`
- **Logo:** original in `brand-src/logo-original.png`. Run `node brand-src/make-logo.cjs` to rebuild `public/logo.png`, favicon and icons from it.
- **Social share image:** run `node brand-src/make-og.cjs` to rebuild `public/og-image.png`.
- **Brand colours:** `src/styles/global.css` (`--color-brand-*`, `--color-accent`)
- **Pages:** `src/pages/` (index, services, about, contact, privacy, terms, 404)
- **Team section (About page):** fill the `team` array in `src/pages/about.astro`

## Contact form
Enquiries are delivered by Web3Forms to connect@cuitatech.com (access key in `src/data/site.ts` → `web3formsKey`).

## Deploy (GCP VM cutia-test-server, 34.14.147.152)
Full details: [DEPLOYMENT-GUIDE.md](DEPLOYMENT-GUIDE.md)

The site is served by nginx from `/var/www/cuita`, next to the school app (own nginx file and certificate; the school app's config is not touched).

- Code on the VM: `/build/cuita-website`
- nginx site: `/etc/nginx/sites-available/cuita` (copied from `deploy/nginx-cuita.conf`)
- Certificate: `/etc/letsencrypt/live/cuita/` (certbot webroot, renews automatically)
- DNS (Hostinger): `A @ → 34.14.147.152`, `www → cuitatech.com`. Keep the MX records (email).

### Update the live site
Edit locally, then `git commit` and `git push`. GitHub Actions (`.github/workflows/deploy.yml`)
test-builds the site, then tells the VM to run `deploy/deploy.sh`. Progress: repo → **Actions** tab.

Manual update (if ever needed), on the VM: `cd /build/cuita-website && bash deploy/deploy.sh`

### One-time setup on the VM
1. `bash deploy/first-setup.sh`: nginx site + HTTPS certificate.
2. `bash deploy/setup-auto-deploy.sh`: creates a deploy key that can only run `deploy.sh`, and prints the 3 GitHub secrets to add (`VM_USER`, `VM_KNOWN_HOSTS`, `VM_SSH_KEY`).
