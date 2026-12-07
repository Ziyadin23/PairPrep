#!/bin/sh
# Nightly Postgres backup: a compressed custom-format dump in /backups, keeping
# the last $BACKUP_KEEP_DAYS days. Runs in the `backup` service (postgres image).
set -eu
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"

while true; do
  file="/backups/pairprep-$(date -u +%Y%m%dT%H%M%SZ).dump"
  if pg_dump --format=custom --compress=9 --file="$file.partial"; then
    mv "$file.partial" "$file"
    echo "backup: wrote $file ($(du -h "$file" | cut -f1))"
  else
    rm -f "$file.partial"
    echo "backup: pg_dump failed" >&2
  fi
  find /backups -name 'pairprep-*.dump' -mtime +"$KEEP_DAYS" -delete
  sleep "$INTERVAL"
done
