#!/usr/bin/env bash
# ONE-TIME: lets GitHub Actions update the website on every push.
# Run on the VM:  cd /build/cuita-website && bash deploy/setup-auto-deploy.sh
# Creates an SSH key that can ONLY run deploy/deploy.sh (no shell, no forwarding).
set -euo pipefail
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
KEY="$HOME/.ssh/cuita_github_deploy"

mkdir -p ~/.ssh && chmod 700 ~/.ssh
[ -f "$KEY" ] || ssh-keygen -t ed25519 -N "" -C "cuita-github-deploy" -f "$KEY" >/dev/null

LINE="command=\"cd $REPO_DIR && bash deploy/deploy.sh\",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty $(cat "$KEY.pub")"
touch ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys
grep -q "cuita-github-deploy" ~/.ssh/authorized_keys || echo "$LINE" >> ~/.ssh/authorized_keys

HOSTKEY="34.14.147.152 $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"

cat <<MSG

========================================================================
Add these 3 secrets in GitHub:
github.com/cuitavlmb/cuita-website -> Settings -> Secrets and variables
-> Actions -> New repository secret
========================================================================

Name: VM_USER
Value:
$USER

Name: VM_KNOWN_HOSTS
Value:
$HOSTKEY

Name: VM_SSH_KEY
Value (copy ALL lines, including BEGIN and END):
$(cat "$KEY")

========================================================================
Never share VM_SSH_KEY anywhere else. It can only run the website deploy.
To turn auto-deploy off: remove the "cuita-github-deploy" line from
~/.ssh/authorized_keys
========================================================================
MSG
