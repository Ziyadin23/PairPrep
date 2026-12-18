#!/bin/sh
# Nightly Postgres backup: a compressed custom-format dump in /backups, keeping
# the last $BACKUP_KEEP_DAYS days. Runs in the `backup` service (postgres image).
set -eu
umask 077
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"

while true; do
  file="/backups/pairprep-$(date -u +%Y%m%dT%H%M%SZ).dump"
  if pg_dump --format=custom --compress=9 --file="$file.partial"; then
    mv "$file.partial" "$file"
    echo "backup: wrote $file ($(du -h "$file" | cut -f1))"
    # Only prune older backups after a fresh backup succeeds.
    find /backups -name 'pairprep-*.dump' -mtime +"$KEEP_DAYS" -delete
  else
    rm -f "$file.partial"
    echo "backup: pg_dump failed; keeping existing backups intact" >&2
  fi
  sleep "$INTERVAL"
done
