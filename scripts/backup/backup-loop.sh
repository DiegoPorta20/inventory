#!/bin/sh
# Runs backup.sh every BACKUP_INTERVAL_HOURS (default 24), starting right away.
# A failed backup is reported and retried at the next interval; it never stops the loop.
set -u

interval_hours="${BACKUP_INTERVAL_HOURS:-24}"
here="$(dirname "$0")"

while true; do
  if ! sh "$here/backup.sh"; then
    echo "backup: FAILED at $(date -u +%Y-%m-%dT%H:%M:%SZ)" >&2
  fi
  sleep "$((interval_hours * 3600))"
done
