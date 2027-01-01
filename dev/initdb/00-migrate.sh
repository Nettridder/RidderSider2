#!/bin/bash
# Runs once, when the database volume is empty: all migrations in order, then the dev seed.
# Skipped on purpose: 010_import_old.sql (needs a dump of the OLD database; not for local use).
# The migrations start with "USE `armeriddereno05`;" (the Domeneshop dev DB). Here that line is removed,
# so the SQL runs in the local database instead.
# 001_schema.sql already contains most later changes, so some upgrade scripts (003, 012 ...) report
# "duplicate column" or "already exists" on a new database. That is expected: --force keeps going.
set -uo pipefail

run() {
  echo "[init] $1"
  sed -E '/^[[:space:]]*USE[[:space:]]+`/d' "$1" | mariadb --force -uroot -p"$MARIADB_ROOT_PASSWORD" "$MARIADB_DATABASE" 2>&1 \
    | grep -E '^ERROR' | sed 's/^/[init]   (ignored) /' || true
}

for file in /migrations/*.sql; do
  case "$(basename "$file")" in 010_*) continue ;; esac
  run "$file"
done

run /seed.sql
echo "[init] done"
