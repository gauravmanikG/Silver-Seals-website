#!/usr/bin/env bash
# Optional extra protection, once the site works through Cloudflare (orange cloud on):
# the server accepts web traffic ONLY from Cloudflare, so attackers cannot skip Cloudflare
# and hit the server's IP directly. SSH stays open.
#   bash lock-to-cloudflare.sh          -> lock
#   bash lock-to-cloudflare.sh unlock   -> open 80/443 to everyone again
set -euo pipefail

if [ "${1:-}" = "unlock" ]; then
  ufw allow 80/tcp
  ufw allow 443/tcp
  echo "Web ports open to everyone again."
  exit 0
fi

RANGES="$(curl -fsS --max-time 20 https://www.cloudflare.com/ips-v4; echo; curl -fsS --max-time 20 https://www.cloudflare.com/ips-v6)"
[ "$(echo "$RANGES" | grep -c .)" -ge 10 ] || { echo "Could not fetch Cloudflare ranges; nothing changed." >&2; exit 1; }

for range in $RANGES; do
  ufw allow from "$range" to any port 80,443 proto tcp comment cloudflare >/dev/null
done
# remove the open-to-everyone rules last, so the site is never unreachable in between
ufw delete allow 80/tcp >/dev/null || true
ufw delete allow 443/tcp >/dev/null || true
echo "Web traffic now accepted only from Cloudflare."
