#!/usr/bin/env bash
# Build the website and publish it to /var/www/cuita.
# Run on the VM:  cd /build/cuita-website && bash deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Pulling latest code"
git pull --ff-only

echo "==> Installing packages"
npm ci --no-audit --no-fund

echo "==> Building"
npm run build

echo "==> Publishing to /var/www/cuita"
command -v rsync >/dev/null || sudo apt-get install -y rsync
rsync -a --delete dist/ /var/www/cuita/

echo "==> Checking"
code=$(curl -s -o /dev/null -w "%{http_code}" --resolve www.cuitatech.com:443:127.0.0.1 https://www.cuitatech.com/ || true)
echo "https://www.cuitatech.com answered: $code (200 = OK; before HTTPS is set up this can be 000)"
echo "Done."
