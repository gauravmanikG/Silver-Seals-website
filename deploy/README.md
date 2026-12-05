# Going live: Hostinger KVM 1 + Cloudflare

```
Visitors ──► Cloudflare (free: CDN, DDoS protection, hides the server)
               │  HTTPS
               ▼
         Hostinger KVM 1, Mumbai, Ubuntu 24.04
           Nginx  ── HTTPS (Let's Encrypt), rate limits, serves images/videos
             │
           Node.js website (systemd: starts on boot, restarts in 2 s)
             │
           PostgreSQL (local only) ── nightly backups, 14 days
```

## Part 1: what you do (about 15 minutes; only payments, accounts and passwords)

1. **Buy the Hostinger KVM 1**
   - Operating system: **Ubuntu 24.04** (plain, no control panel)
   - Location: **India (Mumbai)**
   - When asked for an **SSH key**, paste this one line (it lets me log in without any password):
     ```
     ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICvCWTstsIwU+/bINKcJ+JgnPwBWWrSZr3wJhXtB8Iou silverseals-deploy
     ```
     If you skipped it: hPanel → VPS → Settings → SSH keys → Add, and paste the same line.
   - Choose a root password yourself and keep it safe. I won't need it.
2. **Domain:** buy one if you don't have it (e.g. at Hostinger or any registrar).
3. **Cloudflare:** create a free account at cloudflare.com (your own email and password).
4. **Send me:** the server's IP address (shown in hPanel) and the domain name. Then log in to Cloudflare and your domain registrar in Chrome and leave the tabs open.

## Part 2: what I do

| Step | Command / action | Result |
|---|---|---|
| 1 | `bash deploy/deploy.sh setup <ip> <domain>` | Updates, firewall, fail2ban, Node 22, PostgreSQL, Nginx, swap, backups, auto-start, key-only SSH |
| 2 | `bash deploy/deploy.sh release <ip>` | Website uploaded and running (checked by health test, auto-rollback if not) |
| 3 | `bash deploy/deploy.sh copy-db <ip>` *(optional)* | Existing enquiries copied from this PC |
| 4 | Cloudflare (in Chrome): add the domain, create DNS records `@` and `www` → server IP, set to **DNS only** for now | Domain points to the server |
| 5 | Registrar (in Chrome): change nameservers to the two Cloudflare gives | Cloudflare manages the domain (can take minutes to a few hours) |
| 6 | `bash deploy/deploy.sh https <ip> <domain>` | Free Let's Encrypt certificate, full HTTPS config, auto-renewal |
| 7 | Cloudflare: records → **Proxied** (orange cloud); SSL/TLS → **Full (strict)**; **Always Use HTTPS** on; minimum TLS 1.2 | Traffic goes through Cloudflare, encrypted end to end |
| 8 | `bash deploy/deploy.sh lock <ip>` *(recommended)* | Server only accepts web traffic from Cloudflare; its IP can't be attacked directly |
| 9 | `bash deploy/deploy.sh status <ip>` | Final check |

I'll ask you before steps that need consent: accepting the Let's Encrypt terms (step 6), and changing the nameservers and Cloudflare settings (steps 4, 5 and 7).

## Later: updating the website

After any change on this PC:
```
bash deploy/deploy.sh release <ip>
```
The new version goes into its own folder, is started and health-checked. If it doesn't come up within 20 seconds, the previous version is put back automatically. Visitors see at most a 1–2 second "One moment…" page during the switch. To go back by hand: `bash deploy/deploy.sh rollback <ip>`.

## What keeps it running

| Risk | Protection |
|---|---|
| App crash | systemd restarts it in 2 s, forever |
| Server reboot / Hostinger maintenance | Website, Nginx and PostgreSQL start automatically |
| Database restart / dropped connection | App keeps running and reconnects (see BACKEND-HARDENING-REPORT.md) |
| Traffic floods / attacks | Cloudflare first, then Nginx limits (20 req/s per visitor, 30 connections), then the app's own limits |
| Bad update | Health check + automatic rollback; last 5 releases kept |
| Running out of memory | 2 GB swap; app capped at 1 GB |
| Security patches | Ubuntu installs them automatically |
| Password guessing on SSH | Password login off (key only), fail2ban |
| Certificate expiry | Renews automatically |
| Data loss | Nightly database backup at 03:30, kept 14 days in `/var/backups/silverseals`. Also turn on Hostinger's weekly VPS snapshots/backups in hPanel. |

## Files in this folder

- `deploy.sh`: everything run from this PC
- `server/setup-server.sh`: one-time server setup
- `server/silverseals.service`: systemd service (auto-start, auto-restart, sandboxed)
- `server/nginx-http.conf`, `server/nginx-https.conf`: Nginx before and after HTTPS
- `server/enable-https.sh`: certificate + HTTPS switch (restores the old config if the check fails)
- `server/update-cloudflare-ips.sh`: keeps visitors' real IPs correct (weekly)
- `server/lock-to-cloudflare.sh`: web traffic only via Cloudflare (`unlock` to undo)
- `server/backup.sh`: nightly database backup

The SSH key used for login is on this PC at `C:\Users\gaura\.ssh\silverseals_vps`. Keep it private: whoever has it can log in to the server. To revoke it, remove the key in hPanel.
