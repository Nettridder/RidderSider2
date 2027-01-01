# Prompt for the LLM that writes the import SQL

Paste this into Claude (a chat, or Claude Code in the repo). Attach the three inputs listed below.
**Never attach real data** (names, emails, phone numbers, password hashes). The LLM only needs structure.

## Inputs to attach

1. `old_schema.sql` — the OLD database, structure only (`mysqldump --no-data`).
2. `old_profile.txt` — output of `db/tools/old_db_profile.sh`: row counts and the values of category columns.
3. `db/migrations/001_schema.sql` plus `.info/DatabaseStrukture.md` — the NEW database and its rules.
4. `db/migrations/010_import_old.sql` — an existing import (songs), as an example of the style.

## Prompt

```
You are writing a one-time MySQL/MariaDB 10.11 import script for a choir website.

OLD database: the attached old_schema.sql (Norwegian names: Medlemmar, Songar, Oppdrag ...). Note that login
data is in app_users and the member profile in Medlemmar. Decide how to join them (probably by email) and tell me
the rule you chose.
NEW database: 001_schema.sql and DatabaseStrukture.md (English names, strict rules, audit columns).
When the old tables are imported into the new database they keep their old names and do not clash.

Write db/migrations/011_import_old_rest.sql that copies everything 010_import_old.sql does NOT already copy,
using INSERT ... SELECT from the old tables into the new ones. Rules:
- Keep the old IDs where a new table has the same kind of row, so links stay right.
- Map every old value to a new enum value explicitly with CASE. Use old_profile.txt for the list of old values.
  If an old value has no obvious new value, do NOT guess: put it in a section "QUESTIONS" at the top of your answer.
- Never copy old password hashes unless the algorithm matches password_hash() (bcrypt, starts with $2y$). Otherwise set
  password_hash = NULL, because members get a reset email instead.
- Email: lower-case and trim. If two old rows have the same email, keep the newest and list the others in QUESTIONS.
- File names: old files have flat names. Write the new relative path (for example profile pictures to
  images/profile/<file>), as described in .info/Plan.md (media rule). Do not invent files.
- Start the file with the same safety checks and USE line as 010_import_old.sql. Never write to the live old database.
- No DELETE or DROP except the optional DROP of the copied old tables in the last commented lines.
- At the end, add SELECTs that show how many rows came over per table.
- Order the script so foreign keys are satisfied.

Answer in this order:
1. A table: old table.column -> new table.column, with the rule used and any data that is left out on purpose.
2. QUESTIONS (anything you are unsure about, with the options).
3. The SQL file.
```

## After the LLM answers

Answer its QUESTIONS, ask it to update the file, then follow `.info/MIGRATION.md` from step 4.
Do not run the SQL before a person has read the mapping table.
