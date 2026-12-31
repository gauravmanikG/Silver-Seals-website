#!/usr/bin/env bash
# One-time setup of a fresh Hostinger KVM (Ubuntu 24.04) for the Silver Seals website.
# Run as root on the server:   bash setup-server.sh example.com
# Safe to run again: every step checks what is already done.
set -euo pipefail

DOMAIN="${1:?usage: setup-server.sh <domain, e.g. silverseals.in>}"
APP=silverseals
BASE=/srv/$APP
KIT="$(cd "$(dirname "$0")" && pwd)"
export DEBIAN_FRONTEND=noninteractive

step() { echo; echo "==> $*"; }

step "System updates and automatic security updates"
apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl gnupg ufw fail2ban unattended-upgrades \
  nginx certbot
dpkg-reconfigure -f noninteractive unattended-upgrades
timedatectl set-timezone Asia/Kolkata || true

step "Node.js 22 LTS (official NodeSource packages)"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -yq nodejs
fi
node -v

step "Swap file (extra safety against running out of memory)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

step "Firewall: only SSH, HTTP and HTTPS are open"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

step "fail2ban: blocks repeated SSH login attempts"
systemctl enable --now fail2ban

step "App user and folders"
id -u $APP >/dev/null 2>&1 || useradd --system --home $BASE --shell /usr/sbin/nologin $APP
mkdir -p $BASE/releases $BASE/shared /var/www/letsencrypt
chown -R $APP:$APP $BASE/shared

step "Settings file ($BASE/shared/.env)"
ENV_FILE=$BASE/shared/.env
if [ ! -f "$ENV_FILE" ]; then
  # SMTP_PASS (Google App password) is filled in by hand on the server; the enquiry form needs it
  cat > "$ENV_FILE" <<ENV
PORT=3000
HOST=127.0.0.1
TRUST_PROXY=1
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=enquiry@silverseals.com
SMTP_PASS=
ENQUIRY_TO=sales@silverseals.com
ENV
  chown $APP:$APP "$ENV_FILE"
  chmod 600 "$ENV_FILE"
fi

step "Website service (starts on boot, restarts within 2 s if it ever stops)"
install -m 644 "$KIT/silverseals.service" /etc/systemd/system/$APP.service
systemctl daemon-reload
systemctl enable $APP

step "Nginx: real visitor IPs from Cloudflare, rate limits, HTTP site for the certificate check"
install -m 755 "$KIT/update-cloudflare-ips.sh" /usr/local/sbin/update-cloudflare-ips
/usr/local/sbin/update-cloudflare-ips
echo "0 4 * * 1 root /usr/local/sbin/update-cloudflare-ips >/dev/null 2>&1" > /etc/cron.d/cloudflare-ips
sed "s/__DOMAIN__/$DOMAIN/g" "$KIT/nginx-http.conf" > /etc/nginx/sites-available/$APP
ln -sf /etc/nginx/sites-available/$APP /etc/nginx/sites-enabled/$APP
rm -f /etc/nginx/sites-enabled/default
sed -i 's/^\(\s*\)#\?\s*server_tokens .*/\1server_tokens off;/' /etc/nginx/nginx.conf
nginx -t
systemctl enable nginx
systemctl reload nginx || systemctl restart nginx

step "SSH: key login only (password login switched off)"
if [ -s /root/.ssh/authorized_keys ]; then
  cat > /etc/ssh/sshd_config.d/10-$APP.conf <<SSH
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
SSH
  systemctl reload ssh || systemctl reload sshd || true
else
  echo "   skipped: no SSH key installed for root, password login left on"
fi

echo
echo "Server ready. Next: deploy the site (deploy/deploy.sh), then enable HTTPS (enable-https.sh)."
