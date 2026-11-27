#!/bin/sh
# Restores a backup made by backup.sh into a database.
#   restore.sh /backups/inventory-20260101-030000.sql.gz [target_database]
# The target database defaults to MYSQL_DATABASE. It must exist and should be EMPTY:
# restoring over live data replaces the tables in the dump. Prefer restoring into a new
# database (e.g. inventory_restore) first, check it, and only then switch over.
set -eu

file="${1:?usage: restore.sh <backup.sql.gz> [target_database]}"
: "${MYSQL_HOST:?MYSQL_HOST is required}"
: "${MYSQL_USER:?MYSQL_USER is required}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD is required}"
MYSQL_PORT="${MYSQL_PORT:-3306}"
database="${2:-${MYSQL_DATABASE:?pass a target database or set MYSQL_DATABASE}}"

gzip -t "$file"
export MYSQL_PWD="$MYSQL_PASSWORD"
gzip -dc "$file" | mysql \
  --host="$MYSQL_HOST" --port="$MYSQL_PORT" --user="$MYSQL_USER" \
  --default-character-set=utf8mb4 "$database"
echo "restore: loaded $file into $database"
