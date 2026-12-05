#!/usr/bin/env bash
# Run from this computer (Git Bash), in the website folder.
#
#   bash deploy/deploy.sh setup   <server-ip> <domain>          one-time server setup
#   bash deploy/deploy.sh release <server-ip>                   upload and switch to the current code
#   bash deploy/deploy.sh https   <server-ip> <domain> [email]  certificate + full HTTPS config
#   bash deploy/deploy.sh copy-db <server-ip>                   copy local enquiries to the server (optional)
#   bash deploy/deploy.sh lock    <server-ip>                   accept web traffic only via Cloudflare
#   bash deploy/deploy.sh status  <server-ip>                   health, service and disk overview
#   bash deploy/deploy.sh rollback <server-ip>                  go back to the previous release
#
# Login uses the SSH key ~/.ssh/silverseals_vps (no passwords).
set -euo pipefail

CMD="${1:-}"; IP="${2:-}"
[ -n "$CMD" ] && [ -n "$IP" ] || { sed -n '2,13p' "$0"; exit 1; }
KEY="${SSH_KEY:-$HOME/.ssh/silverseals_vps}"
SSH=(ssh -i "$KEY" -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=15 "root@$IP")
SCP=(scp -i "$KEY" -o StrictHostKeyChecking=accept-new -q)
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

upload_kit() {
  "${SSH[@]}" "mkdir -p /root/silverseals-kit"
  "${SCP[@]}" deploy/server/* "root@$IP:/root/silverseals-kit/"
  "${SSH[@]}" "sed -i 's/\r$//' /root/silverseals-kit/*; chmod +x /root/silverseals-kit/*.sh"
}

case "$CMD" in
setup)
  DOMAIN="${3:?domain needed}"
  upload_kit
  "${SSH[@]}" "bash /root/silverseals-kit/setup-server.sh '$DOMAIN'"
  ;;

release)
  STAMP="$(date +%Y%m%d-%H%M%S)"
  PKG="/tmp/silverseals-$STAMP.tar.gz"
  echo "==> Packing the website ($STAMP)"
  tar -czf "$PKG" --exclude=node_modules --exclude='*.log' package.json package-lock.json server public
  echo "==> Uploading ($(du -h "$PKG" | cut -f1))"
  "${SCP[@]}" "$PKG" "root@$IP:/tmp/release.tar.gz"
  rm -f "$PKG"
  echo "==> Installing and switching on the server"
  "${SSH[@]}" bash -s -- "$STAMP" <<'REMOTE'
set -euo pipefail
STAMP="$1"; BASE=/srv/silverseals; NEW="$BASE/releases/$STAMP"
mkdir -p "$NEW" && tar -xzf /tmp/release.tar.gz -C "$NEW" && rm -f /tmp/release.tar.gz
ln -sfn "$BASE/shared/.env" "$NEW/.env"
cd "$NEW" && npm ci --omit=dev --no-audit --no-fund --loglevel=error
sudo -u silverseals -H node server/migrate.js

PREV="$(readlink -f "$BASE/current" 2>/dev/null || true)"
ln -sfn "$NEW" "$BASE/current.tmp" && mv -T "$BASE/current.tmp" "$BASE/current"
systemctl restart silverseals

# the new version must answer within 20 s, or we go back to the previous one
for i in $(seq 1 20); do
  sleep 1
  if curl -s --max-time 3 http://127.0.0.1:3000/api/health | grep -q '"website":"running"'; then
    echo "   new version is up: $(curl -s http://127.0.0.1:3000/api/health)"
    ls -1dt "$BASE"/releases/* | tail -n +6 | xargs -r rm -rf   # keep the last 5 releases
    exit 0
  fi
done
echo "   !! new version did not start; rolling back" >&2
journalctl -u silverseals -n 30 --no-pager >&2 || true
if [ -n "$PREV" ] && [ -d "$PREV" ]; then
  ln -sfn "$PREV" "$BASE/current.tmp" && mv -T "$BASE/current.tmp" "$BASE/current"
  systemctl restart silverseals
  echo "   previous version restored" >&2
fi
exit 1
REMOTE
  ;;

https)
  DOMAIN="${3:?domain needed}"; EMAIL="${4:-}"
  upload_kit
  "${SSH[@]}" "bash /root/silverseals-kit/enable-https.sh '$DOMAIN' '$EMAIL'"
  ;;

copy-db)
  # Copies the enquiries from the local website database (silver_muller only) to the server.
  # Plain CSV, so it works across PostgreSQL versions (PC: 18, Ubuntu server: 16).
  # Enquiries already on the server are kept; rows with the same id are skipped.
  PGBIN="${PGBIN:-/c/Program Files/PostgreSQL/18/bin}"
  LOCAL_URL="$(grep -E '^DATABASE_URL=' .env | cut -d= -f2- | tr -d '\r')"
  CSV="/tmp/enquiries-$(date +%s).csv"
  "$PGBIN/psql.exe" -d "$LOCAL_URL" -v ON_ERROR_STOP=1 -qc "\\copy (SELECT * FROM enquiries ORDER BY id) TO '$(cygpath -w "$CSV")' CSV HEADER"
  echo "==> $(($(wc -l < "$CSV") - 1)) enquiries exported"
  "${SCP[@]}" "$CSV" "root@$IP:/tmp/enquiries.csv"
  rm -f "$CSV"
  "${SSH[@]}" bash -s <<'REMOTE'
set -euo pipefail
/usr/local/sbin/silverseals-backup            # safety copy first
chmod 644 /tmp/enquiries.csv
sudo -u postgres psql -d silver_muller -v ON_ERROR_STOP=1 -q <<'SQL'
BEGIN;
CREATE TEMP TABLE incoming (LIKE enquiries);
\copy incoming FROM '/tmp/enquiries.csv' CSV HEADER
INSERT INTO enquiries SELECT * FROM incoming ON CONFLICT (id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('enquiries', 'id'), GREATEST((SELECT max(id) FROM enquiries), 1));
COMMIT;
SQL
rm -f /tmp/enquiries.csv
echo "   $(sudo -u postgres psql -d silver_muller -tAc 'SELECT count(*) FROM enquiries') enquiries on the server"
REMOTE
  ;;

lock)
  upload_kit
  "${SSH[@]}" "bash /root/silverseals-kit/lock-to-cloudflare.sh"
  ;;

rollback)
  "${SSH[@]}" bash -s <<'REMOTE'
set -euo pipefail
BASE=/srv/silverseals; CUR="$(readlink -f $BASE/current)"
PREV="$(ls -1dt $BASE/releases/* | grep -v "^$CUR$" | head -1)"
[ -n "$PREV" ] || { echo "no previous release"; exit 1; }
ln -sfn "$PREV" "$BASE/current.tmp" && mv -T "$BASE/current.tmp" "$BASE/current"
systemctl restart silverseals && sleep 2
echo "now running $(basename "$PREV"): $(curl -s http://127.0.0.1:3000/api/health)"
REMOTE
  ;;

status)
  "${SSH[@]}" bash -s <<'REMOTE'
echo "release:  $(basename "$(readlink -f /srv/silverseals/current)" 2>/dev/null)"
echo "health:   $(curl -s --max-time 5 http://127.0.0.1:3000/api/health)"
echo "services: website=$(systemctl is-active silverseals) nginx=$(systemctl is-active nginx) postgres=$(systemctl is-active postgresql)"
echo "uptime:   $(uptime -p)"
echo "memory:   $(free -h | awk '/Mem:/ {print $3 " used of " $2}')"
echo "disk:     $(df -h / | awk 'NR==2 {print $3 " used of " $2}')"
echo "backups:  $(ls -1 /var/backups/silverseals 2>/dev/null | tail -1)"
echo "cert:     $(certbot certificates 2>/dev/null | grep -m1 'Expiry' | sed 's/^ *//')"
REMOTE
  ;;

*) sed -n '2,13p' "$0"; exit 1 ;;
esac
