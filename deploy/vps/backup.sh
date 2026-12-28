#!/bin/bash
# Nightly PostgreSQL backup (run from root cron). Keeps 14 days here and only the newest copy off the server.
set -euo pipefail

DEST=/var/backups/aina
NAME="aina-$(date +%Y%m%d-%H%M%S).dump"
FILE="$DEST/$NAME"

install -d -m 700 "$DEST"
sudo -u postgres pg_dump -Fc aina > "$FILE"
pg_restore --list "$FILE" > /dev/null
(cd "$DEST" && sha256sum "$NAME" > "$NAME.sha256")
chmod 600 "$FILE" "$FILE.sha256"

find "$DEST" -name 'aina-*.dump*' -mtime +14 -delete

# The rclone "crypt" remote for the off-server copy, e.g. AINA_BACKUP_REMOTE=aina-offsite:
if [ -f /etc/default/aina-backup ]; then
    . /etc/default/aina-backup
fi
if [ -z "${AINA_BACKUP_REMOTE:-}" ]; then
    echo 'aina-backup: AINA_BACKUP_REMOTE is not set, so this backup exists only on this server' >&2
    exit 0
fi

rclone copy "$FILE" "$AINA_BACKUP_REMOTE"
rclone copy "$FILE.sha256" "$AINA_BACKUP_REMOTE"
# Read the copy back: a crypt remote has no checksum of its own to compare.
if [ "$(rclone cat "$AINA_BACKUP_REMOTE$NAME" | sha256sum | cut -d' ' -f1)" != "$(cut -d' ' -f1 "$FILE.sha256")" ]; then
    echo "aina-backup: the off-server copy of $NAME does not match" >&2
    exit 1
fi
# The new copy is proven good, so the older ones can go.
rclone delete "$AINA_BACKUP_REMOTE" --filter "- $NAME*" --filter '+ aina-*.dump*' --filter '- *'
