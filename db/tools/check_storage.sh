#!/usr/bin/env bash
# Checks that every file name saved in the new database exists in the storage folder. Read-only: changes nothing.
# Run on the SSH host (ssh.domeneshop.no), where both the database and ./storage can be reached.
#
#   MYSQL_PWD='<password>' bash db/tools/check_storage.sh <db-host> <db-user> <database> [storage-folder]
#   example: MYSQL_PWD='...' bash check_storage.sh armeriddereno05.mysql.domeneshop.no armeriddereno05 armeriddereno05 ./storage
#
# Folders (the same as the app uses, see app/js/global.js):
#   members.image_file           -> storage/images/profile/
#   login_backgrounds.file       -> storage/images/backgrounds/
#   documents.file               -> storage/<the path in the database>
#   songs.sheet_file             -> storage/songs/pdf/
#   song_voice_files.file        -> storage/songs/melody/
#   songs.choreography_url       -> storage/songs/video/   (only when it is not a web address)
# Prints MISSING <folder><name> for every file that is not there, and a count per folder at the end.
set -uo pipefail

if [ $# -lt 3 ] || [ $# -gt 4 ]; then
  echo "Usage: MYSQL_PWD='...' bash $0 <db-host> <db-user> <database> [storage-folder]" >&2
  exit 2
fi
HOST="$1"; DB_USER="$2"; DB="$3"; STORAGE="${4:-./storage}"

case "$DB" in
  armeriddere|armeriddere3) echo "REFUSED: $DB is the old site's database." >&2; exit 1 ;;
esac
[ -d "$STORAGE" ] || { echo "Storage folder not found: $STORAGE" >&2; exit 1; }
[ -n "${MYSQL_PWD:-}" ] || { echo "Set the password first: MYSQL_PWD='...' bash $0 ..." >&2; exit 2; }

TOTAL_MISSING=0
check() {   # <folder inside storage> <sql that returns file names>
  local folder="$1" query="$2" names checked=0 missing=0 name
  names=$(mariadb --batch --skip-column-names -h "$HOST" -u "$DB_USER" "$DB" -e "$query") || { echo "Database query failed for $folder" >&2; return; }
  while IFS= read -r name; do
    [ -z "$name" ] && continue
    checked=$((checked + 1))
    if [ ! -f "$STORAGE/$folder$name" ]; then echo "MISSING $folder$name"; missing=$((missing + 1)); fi
  done <<< "$names"
  echo "== ${folder:-(as saved)}: $checked checked, $missing missing"
  TOTAL_MISSING=$((TOTAL_MISSING + missing))
}

check "images/profile/"     "SELECT DISTINCT image_file FROM members WHERE image_file IS NOT NULL AND image_file <> ''"
check "images/backgrounds/" "SELECT DISTINCT file FROM login_backgrounds"
check ""                    "SELECT DISTINCT file FROM documents"
check "songs/pdf/"          "SELECT DISTINCT sheet_file FROM songs WHERE sheet_file IS NOT NULL AND sheet_file <> '' AND sheet_file NOT LIKE 'http%'"
check "songs/melody/"       "SELECT DISTINCT file FROM song_voice_files WHERE file NOT LIKE 'http%'"
check "songs/video/"        "SELECT DISTINCT choreography_url FROM songs WHERE choreography_url IS NOT NULL AND choreography_url <> '' AND choreography_url NOT LIKE 'http%'"

echo "Missing in total: $TOTAL_MISSING"
[ "$TOTAL_MISSING" -eq 0 ]
