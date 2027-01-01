#!/usr/bin/env bash
# Empties the DEV database completely: drops every table (and view) in it. Test data only.
#
#   MYSQL_PWD='<password>' bash db/tools/reset_dev_db.sh <host> <user> <database>
#   example:  MYSQL_PWD='...' bash db/tools/reset_dev_db.sh armeriddereno05.mysql.domeneshop.no armeriddereno05 armeriddereno05
#
# Afterwards load the schema again, in this order (see .info/MIGRATION.md):
#   001_schema.sql, 002_start_data.sql, 003..006, 012..016 (errors about "already exists / duplicate column" are fine),
#   017_optional_member_fields.sql, then the old data, 010, 011, the CSV import.
#
# SAFETY
#   * Refuses the old live databases (armeriddere, armeriddere3).
#   * Shows what is in the database and makes you type its name before anything is dropped.
#   * The password goes in MYSQL_PWD (not on the command line, so it does not show in the process list).
#   * There is no undo. Make a dump first if you are not sure:  mysqldump -h HOST -u USER DB > backup.sql
set -uo pipefail

if [ $# -ne 3 ]; then
  echo "Usage: MYSQL_PWD='...' bash $0 <host> <user> <database>" >&2
  exit 2
fi
HOST="$1"; USER_NAME="$2"; DB="$3"

case "$DB" in
  armeriddere|armeriddere3)
    echo "REFUSED: $DB is the OLD live site's database. This script only empties the new dev database." >&2
    exit 1 ;;
esac
if [ -z "${MYSQL_PWD:-}" ]; then
  echo "Set the password first:  MYSQL_PWD='...' bash $0 ..." >&2
  exit 2
fi

run() { mariadb --batch --skip-column-names -h "$HOST" -u "$USER_NAME" "$DB" "$@"; }

TABLES=$(run -e "SELECT CONCAT('\`', TABLE_NAME, '\`') FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'") || { echo "Could not read the database." >&2; exit 1; }
VIEWS=$(run -e "SELECT CONCAT('\`', TABLE_NAME, '\`') FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'VIEW'") || exit 1

if [ -z "$TABLES$VIEWS" ]; then echo "$DB is already empty."; exit 0; fi

echo "Database $DB on $HOST has these tables and the row counts below:"
run -e "SELECT TABLE_NAME, TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME"
echo
echo "ALL of them will be DROPPED. There is no undo."
printf "Type the database name (%s) to continue: " "$DB"
read -r ANSWER
if [ "$ANSWER" != "$DB" ]; then echo "Not the same. Nothing was changed."; exit 1; fi

SQL="SET FOREIGN_KEY_CHECKS = 0;"
for v in $VIEWS;  do SQL="$SQL DROP VIEW IF EXISTS $v;"; done
for t in $TABLES; do SQL="$SQL DROP TABLE IF EXISTS $t;"; done
SQL="$SQL SET FOREIGN_KEY_CHECKS = 1;"
run -e "$SQL" || { echo "Drop failed. Some tables may be left." >&2; exit 1; }
echo "Done. $DB is empty. Load the schema again (see the top of this file)."
