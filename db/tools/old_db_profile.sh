#!/bin/bash
# Makes a SAFE summary of the OLD database for the migration helper (a person or an LLM):
#   1. row count per table
#   2. the values of "category" columns (few different values: Status, Stemmegruppe, Svar ...) with counts
# It never prints names, emails, phone numbers, passwords or tokens. Still: read the output before you share it.
#
# Run it on the Domeneshop SSH host (the database is only reachable from there):
#   ssh <user>@ssh.domeneshop.no
#   bash old_db_profile.sh <database> <db-user> <db-host>      (asks for the password)
# Example: bash old_db_profile.sh armeriddere armeriddere armeriddere.mysql.domeneshop.no > old_profile.txt
set -euo pipefail
DB="${1:?database name}"; USER_="${2:?database user}"; HOST="${3:?database host}"

# The password goes in an environment variable, not on the command line (other users on the host can see command lines).
read -r -s -p "Password for $USER_: " MYSQL_PWD; echo >&2
export MYSQL_PWD
q() { mysql -h "$HOST" -u "$USER_" -N -B "$DB" -e "$1"; }

echo "## Row counts"
for t in $(q "SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'" | cut -f1); do
  printf '%s\t%s\n' "$t" "$(q "SELECT COUNT(*) FROM \`$t\`")"
done

echo
echo "## Category columns (table.column: value = count)"
q "SELECT table_name, column_name FROM information_schema.columns
   WHERE table_schema = '$DB'
     AND data_type IN ('enum','tinyint','smallint','char','varchar','int')
     AND (character_maximum_length IS NULL OR character_maximum_length <= 50)
     AND column_name NOT REGEXP '(^|_)(id|key)$|namn|navn|name|epost|email|mail|tlf|tel|phone|passord|password|hash|token|pass|primkey'
     AND table_name IN (SELECT table_name FROM information_schema.tables WHERE table_schema = '$DB' AND table_type = 'BASE TABLE')" |
while IFS=$'\t' read -r t c; do
  stats=$(q "SELECT COUNT(*), COUNT(DISTINCT \`$c\`) FROM \`$t\`")
  rows=${stats%%$'\t'*}; distinct=${stats##*$'\t'}
  if [ "$distinct" -ge 1 ] && [ "$distinct" -le 15 ] && [ $((distinct * 4)) -le "$rows" ]; then
    echo "$t.$c:"
    q "SELECT \`$c\`, COUNT(*) FROM \`$t\` GROUP BY \`$c\` ORDER BY 2 DESC" | sed 's/^/    /; s/\t/ = /'
  fi
done
