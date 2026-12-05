#!/usr/bin/env bash
# Nightly backup of the website database. Keeps the last 14 days.
# Restore example:  sudo -u postgres pg_restore --clean -d silver_muller /var/backups/silverseals/silver_muller-YYYY-MM-DD.dump
set -euo pipefail
DIR=/var/backups/silverseals
mkdir -p "$DIR"
FILE="$DIR/silver_muller-$(date +%F).dump"
sudo -u postgres pg_dump -Fc silver_muller > "$FILE.tmp" && mv "$FILE.tmp" "$FILE"
chmod 600 "$FILE"
find "$DIR" -name 'silver_muller-*.dump' -mtime +14 -delete
