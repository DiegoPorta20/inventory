#!/bin/sh
# One backup of the inventory database: a gzip-compressed, consistent dump written to $BACKUP_DIR.
# Reads MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE, BACKUP_DIR and
# BACKUP_RETENTION_DAYS from the environment. Exits non-zero if the dump cannot be verified.
set -eu

: "${MYSQL_HOST:?MYSQL_HOST is required}"
: "${MYSQL_USER:?MYSQL_USER is required}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD is required}"
: "${MYSQL_DATABASE:?MYSQL_DATABASE is required}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
stamp="$(date -u +%Y%m%d-%H%M%S)"
target="$BACKUP_DIR/${MYSQL_DATABASE}-${stamp}.sql.gz"
partial="$target.partial"

# The password travels in the environment, not in the process list.
export MYSQL_PWD="$MYSQL_PASSWORD"

# --single-transaction gives a consistent snapshot without locking writers (InnoDB).
mysqldump \
  --host="$MYSQL_HOST" --port="$MYSQL_PORT" --user="$MYSQL_USER" \
  --single-transaction --routines --triggers --no-tablespaces --set-gtid-purged=OFF \
  --default-character-set=utf8mb4 \
  "$MYSQL_DATABASE" | gzip -9 >"$partial"

# A truncated or corrupt file is worse than none: verify before keeping it.
gzip -t "$partial"
if ! gzip -dc "$partial" | tail -n 5 | grep -q "Dump completed"; then
  rm -f "$partial"
  echo "backup: dump of $MYSQL_DATABASE did not finish correctly" >&2
  exit 1
fi
mv "$partial" "$target"
echo "backup: wrote $target ($(wc -c <"$target") bytes)"

# Keep the last N days.
find "$BACKUP_DIR" -name "${MYSQL_DATABASE}-*.sql.gz" -type f -mtime "+$BACKUP_RETENTION_DAYS" -print -delete |
  sed 's/^/backup: removed old /'
