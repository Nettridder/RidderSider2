# Migrating the old site (RidderSider) to RidderSider2

Goal: move all data from the old Domeneshop database to the new one, with an LLM writing the mapping SQL and people checking it.

**Rule 1: the LLM never sees real data.** It gets the structure, row counts and lists of category values (Status, Stemmegruppe ...). It writes SQL. The SQL is run by you, on your own copy of the data. Member names, emails, phone numbers and password hashes stay out of any chat.

**Rule 2: never run anything against the old live database except read-only dumps.** The old site stays online until the new one is accepted.

**Rule 3: rehearse first.** Run the import on the dev database `armeriddereno05` (emptied first, step 4) until the checks in step 5 are clean. There is no Docker or Codespaces setup any more; everything runs on Domeneshop. Only then run it on the dev database, and at cutover on the production one.

Already written: `db/migrations/010_import_old.sql` (songs, voice files, genres). This process covers the rest: members, repertoire, practice logs, song knowledge, plans, resolutions, achievements, and the files.

## Overview

| # | Step | Who | Output |
|---|---|---|---|
| 1 | Export old structure and a safe profile | You, on the SSH host | `old_schema.sql`, `old_profile.txt` |
| 2 | Mapping and import SQL (drafted, redo with an LLM if the schema changes) | LLM + you | `db/migrations/011_import_old_rest.sql` |
| 3 | A person reviews the mapping | You + a second person | Approved mapping |
| 4 | Export the old DATA, load it in a rehearsal database, run the import | You | Filled rehearsal database |
| 4b | Fix members and boards from the CSV lists | You | `old_csv_import.sql` run |
| 5 | Verify | You | Clean `verify_import.sql` result |
| 6 | Copy the files (pictures, PDFs, sound) | You | Files in `~/storage/` |
| 7 | Run on dev, then accept | You + board | Dev site with real data |
| 8 | Cutover (production) | You | New site live |

## 1. Export the old structure and a safe profile

Domeneshop databases can only be reached from inside their network, so work on the SSH host.

```sh
ssh <user>@ssh.domeneshop.no

# structure only, no rows
mysqldump --no-data --skip-comments --no-tablespaces \
  -h <old-db-name>.mysql.domeneshop.no -u <old-db-user> -p <old-db-name> > old_schema.sql

# row counts + category values (no names, emails, passwords)
# copy db/tools/old_db_profile.sh to the host first (scp or paste)
bash old_db_profile.sh <old-db-name> <old-db-user> <old-db-name>.mysql.domeneshop.no > old_profile.txt
```

Copy both files to your computer (`scp <user>@ssh.domeneshop.no:old_schema.sql .`). Open `old_profile.txt` and check that it holds no personal data before it goes anywhere. Delete both files from the server afterwards.

Find the database name, user and host in the Domeneshop control panel, under Databases. Do not use the values from old files in this repo.

## 2. The mapping (drafted 01.01.2027)

`db/migrations/011_import_old_rest.sql` is written from `old_schema.sql` and `old_profile.txt` (no real data). Tested only on invented rows, so it is a draft until step 5 is clean on the real data. To redo or extend it with an LLM, use `db/tools/migration_prompt.md`.

| Old | New | Rule |
|---|---|---|
| `Medlemmar` + `app_users` (joined on email) | `members` | New ids. The owner made by `002` is kept; an old row with the same email is mapped to it. `app_users`-only people are added too. |
| `Stemmegruppe` | `voice_group` | 1.Tenor T1, 2.Tenor T2, 1.Bass B1, 2.Bass B2, Dirigent DIR |
| `Status` | `status` | aktiv, styret = active; yppcom = former; permitert = `@permitert_status` |
| `HarAdminTilgang` | `roles` | 1 = `["admin"]`, else `[]` |
| `password_hash` | `password_hash` | kept only if it starts with `$2y$` (app_users first), else NULL |
| no rank in old data | `rank` | `@default_rank` (ridder) |
| `Oppretta` | `joined_year`, `joined_term` | guessed from creation date |
| `Eigenøving` | `practice_logs` | minutes > 600 cut to 600, < 1 skipped |
| `MedlemmarSongar` | `member_songs` | Ja = 2, Nja = 1, Nei = 0; only rows with knowledge or favourite |
| `Repertoar`, `RepertoarSongar` | `repertoires`, `repertoire_songs` | ids kept; order = order added |
| `Øvingsplan` | `practice_plans` | Info + Oppsummering become the description |
| `Resolusjonar` | `resolutions` | vår = spring, høst/haust = autumn |
| `MedlemmarAchievements` + `Achievements` | `member_achievements` | all 29 old achievements are in `api/_lib/achievements.php`; `019_old_achievements.sql` maps old id to key and copies the holders (`011` only copied the 15 it could match by title) |
| `Bilete` with `ErLoginBilete = 1` | `login_backgrounds` | |
| `Setup` | `practice_competitions` | one row if both dates are set |
| `Oppdrag`, `OppdragMedlemmar`, `Oppdragsrepertoar` | not copied | see below |
| `Authtokens`, `password_reset_tokens`, `Tilbakemeldingar`, `mainwp_*`, `view_*`, `Bakgrunnar` | not copied | tokens, spam/WordPress, views, empty |

Open questions are listed at the bottom of `011_import_old_rest.sql`. The important ones:
- **Gigs (376 gigs, 11 127 answers).** The new site has no tables for them. Decide before the old database is ever deleted: archive as CSV, or build the feature.
- **Rank, semester joined, semester left.** Not in the old data. The board must set them in Admin.
- **Board members (`styret`)** get no role. Give Admin / Note Admin by hand.
- **`permitert`** (2 members): active or former?

## 3. Review (two people)

Read the mapping table and the SQL, not only the summary. Look for: a `CASE` without `ELSE` (silently becomes NULL), joins that drop rows (`INNER JOIN` where a `LEFT JOIN` is needed), and any `DELETE`/`DROP`.

## 4. Rehearsal: load the old data, run the import

**Databases:** the old site is `armeriddere3` (read only, never written to). The new site's database is `armeriddereno05`. The scripts refuse to run against `armeriddere` or `armeriddere3`.

**Step 0, start from an empty new database.** The current content of `armeriddereno05` is test data. Empty it (drops every table, asks you to type the database name first):

```sh
MYSQL_PWD='<password>' bash db/tools/reset_dev_db.sh <host> <user> armeriddereno05
```

It has to run where the database can be reached (the SSH host, or a tunnel). Copy the file there with `scp` first. Then load, in this order: `001_schema.sql`, `002_start_data.sql`, `016_notifications.sql`, `017_optional_member_fields.sql` (errors from `003` to `006` and `012` to `015` are not needed on a fresh schema, because `001` already has their changes). `002` creates the owner account (id 1); it is kept by the later steps.

**Order matters:** the new schema (`001`, `002`, ... ) must already be in the database BEFORE you load the old tables. `001` and `002` refuse to run when old tables are present (safety check).

Export the data from the old site (read-only) and load it into the new database `armeriddereno05`, which now has the new schema.

On the SSH host:

```sh
mysqldump --single-transaction --no-tablespaces --skip-comments \
  -h <old-db-name>.mysql.domeneshop.no -u <old-db-user> -p <old-db-name> \
  Medlemmar app_users MedlemmarSongar MedlemmarAchievements Achievements \
  Songar Stemmefiler Sjangrar SongarSjangrar Repertoar RepertoarSongar \
  Eigenøving Øvingsplan Resolusjonar Setup Bilete > old_data.sql
scp <user>@ssh.domeneshop.no:old_data.sql .     # then delete it on the server
```

Add `Oppdrag OppdragMedlemmar Oppdragsrepertoar` to the table list to get the gig data too (for an archive: export them as CSV in phpMyAdmin). The table list above already holds everything `011` needs. The dump holds real personal data: keep it on your computer only. Files named `old_*.sql` and `old_*.txt` are ignored by git, so name yours that way, or keep them outside the project folder.

In `armeriddereno05` the old tables and the new ones live side by side. On the SSH host (password in `MYSQL_PWD`, not on the command line):

```sh
export MYSQL_PWD='<password of armeriddereno05>'
H=<armeriddereno05 host>; U=<user>
mariadb -h $H -u $U armeriddereno05 < old_data.sql
mariadb -h $H -u $U armeriddereno05 < db/migrations/010_import_old.sql
mariadb -h $H -u $U armeriddereno05 < db/migrations/011_import_old_rest.sql
```

(Or paste the files in the Domeneshop database browser, one by one.) If the run fails or you change the SQL: empty the database with `db/tools/reset_dev_db.sh` and run everything again. Never patch the rehearsal database by hand: the aim is a script that works on an empty database.

## 4b. Fix members and fill the boards from the member lists (CSV)

The CSV lists from the board are better than the old database for who is a member, status, rank, semesters and boards. `db/tools/import_csv.py` turns them into one SQL file. Run it on your own computer, then run the SQL in the same database, right after `011`.

```sh
python3 db/tools/import_csv.py \
  --active-list ~/Desktop/aktive_medlemmer.csv \
  --active      ~/Desktop/1-Aktive-medlemmer-2027-01-01.csv \
  --history     ~/Desktop/2-Medlemshistorie-2027-01-01.csv \
  --boards      ~/Desktop/3-Styreoversikt-2027-01-01.csv \
  --aliases     ~/Desktop/aliases.txt \      # optional, see below
  --fixes       ~/Desktop/fixes.txt          # optional: "Full name: status=former"
# writes ~/Desktop/old_csv_import.sql and prints the list of things to check
```

The SQL contains names, phone numbers and emails: never commit it, delete it when you are done. It does not contain birth dates (used only to match people).

Needs `017_optional_member_fields.sql` first (email, voice group and joined semester may be empty); the SQL stops with an error if it is missing.

**Empty stays empty.** A missing email, phone, voice group or start semester is saved as NULL. Nothing is made up: no placeholder emails, no guessed voice. The app handles the empty values (admin form, attendance list with a group "Stemmegruppe ikke satt", public page group "Medlemmer"). A member without email cannot log in or get email until an admin fills it in.

What it does:
- Everyone in the history becomes a member (also people with no voice group). People who are already in the database are matched by email, then by first + last name, and corrected. The rest are added. A value that is empty in the lists never erases one that is already in the database.
- Status: last semester "Aktiv" means active, otherwise former. Joined and left semester come from the history.
- Rank: from the active list. Otherwise from Dekor in the history: one star = Ridder av 1. klasse, two = Kommandørridder, three = Storridder. No star means Aspirant, Knekt or Ridder, and the file does not say which: up to 1 semester = Knekt, more = Ridder (a guess; the report counts them).
- Phone and description: from the active lists.
- All 62 boards. Each officer is linked to a member row; the number in front of the name becomes `<role>_number`. An officer who is not in the history at all is added as a former member with only a name (and listed in the report).
- **Everybody is shown on the public page** (`show_public = 1`). A member who does not want it turns it off in their profile, or mails the admin, who turns it off.

**The list of things to correct.** The script writes `medlemmer_rettelser.csv` (next to the history file, or `--report`): one row per problem, with the columns Type, Hvem, Felt, Problem and an empty column for the right value. It opens in Excel. It lists missing voice groups, missing start semesters, voice groups that differ between the lists, swapped names, names that do not match, active members without email or phone, and board cells that could not be read. Fix the source CSVs (or the member in Admin) and run the script again on an emptied database. The file has names: never commit it, delete it when done.

Other things to know:
- **Names that do not match** (spelling, nicknames). Write them in `aliases.txt`, one per line: `Name in the board list = Name in the history`, then run again.
- **Swapped first and last name** in the history (found for 4 people). The script swaps them when the name lists reveal it; other rows with the same mistake are not found. Check the public member page.
- **Nicknames in quotes** in the history (like `"JoDa"`) are kept as written.
- **Two people in one board cell:** the first one is used.

Run it as many times as you like on a fresh database: the SQL is built for one run per database.

## 5. Verify

```sh
mariadb -h $H -u $U armeriddereno05 < db/tools/verify_import.sql
```

- Row counts: every difference between old and new must have a written reason. Put the reasons at the bottom of this file.
- The orphan checks should be 0, except "members without a password" (expected, see step 7).
- Log in as your own migrated user (after a reset) and check by hand: your profile, practice history, songs you know, one repertoire, the member list, the documents list.
- Ask two other members to check their own profile data.

## 6. Copy the files

The split is: the **database** (`armeriddereno05`) holds the relations and the text, the **files** live in `./storage` on the SSH host, outside the web root, and are served by `api/media.php`. The database only holds file names. The files are already in `./storage` (nothing to copy from the old site any more), so the job is to check that the names in the database match the files on disk.

Folders the app expects inside `storage/` (same as `app/js/global.js`): `images/profile/`, `images/backgrounds/`, `songs/pdf/` (sheet music), `songs/melody/` (voice files), `songs/video/` (choreography files), `documents/` (the database holds the path from `storage/`).

On the SSH host, read-only, from the home folder:

```sh
MYSQL_PWD='<password>' bash check_storage.sh <armeriddereno05 host> <user> armeriddereno05 ./storage
```

(`scp db/tools/check_storage.sh` to the host first.) It prints `MISSING <folder><file>` for every name that is in the database but not on disk, and a count per folder. Fix a mismatch by moving the file, or by correcting the name in the database, and run it again until it says 0. Files on disk that no database row uses are not reported; they are harmless. `010_import_old.sql` explains the flat old file names.

## 7. Run on dev

1. Take a backup of the dev database (phpMyAdmin → Export).
2. In phpMyAdmin, import `old_data.sql`, then run `010_import_old.sql` and `011_import_old_rest.sql` (put the dev database name on the `USE` line first).
3. Run `db/tools/verify_import.sql` again.
4. Drop the copied old tables: the `DROP TABLE` line at the end of the import scripts.
5. Invite members. Everyone without a password uses "Glemt passord" on the login page, or an admin sends an invitation from Admin → Medlemmer.
6. Let the board test for a week. Fix issues by changing the import script and repeating from step 4 on a fresh database.

## 8. Cutover

1. Tell members the old site is read-only from date X.
2. Take a last export of the old data (step 4 commands) and a full backup of the old site, files included. Keep it offline for a year.
3. Run the approved import on the production database.
4. Check the files again (step 6).
5. Point the domain, verify, and only then remove the old site.
6. Do not copy any code from the old site. It held backdoors (see `damaged-files.txt`).

## Decisions and differences

Fill this in during steps 3–5.

| Topic | Decision | Reason |
|---|---|---|
| `permitert` members | Former | Decided 01.01.2027 (`@permitert_status` in `011`) |
| Gigs (Oppdrag) and the answers | Not copied, on purpose | Decided 01.01.2027. The old database stays as it is until the new site is accepted |
| Board H03 Noteridder | Johannes Dag Ødegård (number 10) | Decided 01.01.2027; the source CSV was corrected |
| Kristoffer Terjesen | 1. Bass | Decided 01.01.2027; the history CSV was corrected |
| Members without email | Email stays empty (NULL), not a placeholder | Decided 01.01.2027; `017` makes the column optional |
| Members without voice group or start semester | Stay empty | Decided 01.01.2027 |
| Rank | List, then stars in Dekor, then: up to 1 semester = Knekt, more = Ridder | No rank or ridderprøve data exists anywhere else (old database checked) |
| Public page | Everybody is shown (`show_public = 1`); a member asks to be removed | Decided 01.01.2027 |
| Erling Arneberg Austrheim | Former (`--fixes`), email from the old database | The history wrongly says "Aktiv" |
| Files | Already in `./storage` on the SSH host; database has names and text | `check_storage.sh` verifies |
| Row count differences | | |
