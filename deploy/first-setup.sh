#!/usr/bin/env bash
# ONE-TIME setup of www.cuitatech.com on the VM (run after cloning the repo):
#   cd /build/cuita-website && bash deploy/first-setup.sh
# Adds its own nginx site + certificate. The school app's nginx files and
# certificates are not changed. If an nginx test fails, the new site is removed.
set -uo pipefail
cd "$(dirname "$0")/.."

fail() { echo; echo "!! $1"; exit 1; }

echo "==> 1/5 Folders"
sudo mkdir -p /var/www/cuita /var/www/certbot/.well-known/acme-challenge
sudo chown "$USER:$USER" /var/www/cuita

echo "==> 2/5 Build and publish the website"
bash deploy/deploy.sh || fail "Build failed (see messages above)."

echo "==> 3/5 Temporary http site (for the certificate check)"
sudo cp deploy/nginx-cuita-http.conf /etc/nginx/sites-available/cuita
sudo ln -sf /etc/nginx/sites-available/cuita /etc/nginx/sites-enabled/cuita
if ! sudo nginx -t; then
  sudo rm -f /etc/nginx/sites-enabled/cuita
  sudo systemctl reload nginx
  fail "nginx test failed - new site removed, school app untouched."
fi
sudo systemctl reload nginx
sleep 3
echo "http://www.cuitatech.com -> $(curl -s -o /dev/null -w '%{http_code}' http://www.cuitatech.com/) (expect 200)"

echo "==> 4/5 HTTPS certificate"
sudo certbot certonly --webroot -w /var/www/certbot --cert-name cuita \
  -d cuitatech.com -d www.cuitatech.com \
  --deploy-hook "systemctl reload nginx" \
  || fail "Certificate failed. The site still works on http. Check DNS: nslookup cuitatech.com -> 34.14.147.152"

echo "==> 5/5 Full https site"
sudo cp deploy/nginx-cuita.conf /etc/nginx/sites-available/cuita
if ! sudo nginx -t; then
  sudo cp deploy/nginx-cuita-http.conf /etc/nginx/sites-available/cuita
  sudo nginx -t && sudo systemctl reload nginx
  fail "nginx https test failed - went back to the http-only site."
fi
sudo systemctl reload nginx
sleep 3

echo
echo "==> Checks"
for u in https://www.cuitatech.com/ https://cuitatech.com/ http://cuitatech.com/ http://www.cuitatech.com/ https://www.cuitatech.com/contact https://www.cuitatech.com/no-such-page; do
  curl -s -o /dev/null -w "$u -> %{http_code} %{redirect_url}\n" "$u"
done
echo "-- school app (must still be 200):"
curl -s -o /dev/null -w "https://jnanadweepaeworldcjhalli.in/parent-login -> %{http_code}\n" https://jnanadweepaeworldcjhalli.in/parent-login
curl -s -o /dev/null -w "copy 3000 -> %{http_code}\n" http://127.0.0.1:3000/parent-login
curl -s -o /dev/null -w "copy 3001 -> %{http_code}\n" http://127.0.0.1:3001/parent-login
echo "-- certificate renewal test:"
sudo certbot renew --dry-run 2>&1 | tail -3
echo
echo "Expected: www 200, the other cuitatech links 301 -> https://www.cuitatech.com/, no-such-page 404, school 200."
