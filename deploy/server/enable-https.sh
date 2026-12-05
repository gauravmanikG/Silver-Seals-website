#!/usr/bin/env bash
# Gets a free Let's Encrypt certificate and switches Nginx to the full HTTPS setup.
# Run as root on the server AFTER the domain points to this server:
#   bash enable-https.sh example.com [email-for-expiry-notices]
# By running this you accept the Let's Encrypt Subscriber Agreement.
# Renewal is automatic (certbot's timer); Nginx reloads itself after each renewal.
set -euo pipefail
DOMAIN="${1:?usage: enable-https.sh <domain> [email]}"
EMAIL="${2:-}"
KIT="$(cd "$(dirname "$0")" && pwd)"

if [ -n "$EMAIL" ]; then CONTACT=(-m "$EMAIL"); else CONTACT=(--register-unsafely-without-email); fi

certbot certonly --webroot -w /var/www/letsencrypt \
  -d "$DOMAIN" -d "www.$DOMAIN" \
  --agree-tos --non-interactive "${CONTACT[@]}" \
  --deploy-hook "systemctl reload nginx"

CONF=/etc/nginx/sites-available/silverseals
cp "$CONF" "$CONF.before-https"
sed "s/__DOMAIN__/$DOMAIN/g" "$KIT/nginx-https.conf" > "$CONF"
if ! nginx -t; then
  cp "$CONF.before-https" "$CONF"   # put the working config back; the site stays up
  echo "New config failed the check; previous config restored." >&2
  exit 1
fi
systemctl reload nginx
echo "HTTPS is on for https://$DOMAIN"
