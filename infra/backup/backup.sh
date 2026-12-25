#!/bin/sh
# Nightly Postgres backup: a compressed custom-format dump in /backups, keeping
# the last $BACKUP_KEEP_DAYS days. Runs in the `backup` service (postgres image).
set -eu
umask 077
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"
RETRY=300

# Checked before the first dump: `find` or `sleep` failing on a bad value later would
# restart the container and write another dump each time.
for setting in "BACKUP_KEEP_DAYS=$KEEP_DAYS" "BACKUP_INTERVAL_SECONDS=$INTERVAL"; do
  case "${setting#*=}" in
    0 | *[!0-9]*)
      echo "backup: $setting is not a whole number above 0; no backups are being made" >&2
      exit 1
      ;;
  esac
done

while true; do
  file="/backups/pairprep-$(date -u +%Y%m%dT%H%M%SZ).dump"
  if pg_dump --format=custom --compress=9 --file="$file.partial"; then
    # Give dumps to the owner of the folder, who restores them and copies them elsewhere.
    chown "$(stat -c %u:%g /backups)" "$file.partial" || echo "backup: $file stays owned by root" >&2
    mv "$file.partial" "$file"
    echo "backup: wrote $file ($(du -h "$file" | cut -f1))"
    # Only prune older backups after a fresh backup succeeds.
    find /backups -name 'pairprep-*.dump' -mtime +"$KEEP_DAYS" -delete
    sleep "$INTERVAL"
  else
    # After a server restart, for example, Postgres may not be ready yet.
    rm -f "$file.partial"
    echo "backup: pg_dump failed; keeping existing backups intact, next try in $RETRY seconds" >&2
    sleep "$RETRY"
  fi
done
