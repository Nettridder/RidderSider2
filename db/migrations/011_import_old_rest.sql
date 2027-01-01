-- 011_import_old_rest.sql — copies members and everything else from the old site. Run ONCE, AFTER 010_import_old.sql.
-- Written from old_schema.sql + old_profile.txt (structure and counts only) on 01.01.2027. READ .info/MIGRATION.md first.
--
-- Before running (in the DEV database, never the old live one):
--   1. Load the old DATA into it (see .info/MIGRATION.md step 4). These old tables must exist:
--        Medlemmar, app_users, Eigenøving, MedlemmarSongar, MedlemmarAchievements, Achievements,
--        Repertoar, RepertoarSongar, Øvingsplan, Resolusjonar, Bilete, Setup
--      and 010_import_old.sql must have run (songs keep their old IDs; this file relies on that).
--   2. Run the WHOLE file in ONE session (phpMyAdmin "SQL" tab, or one mariadb command). It uses temporary tables.
--
-- Members get NEW ids (the owner made by 002_start_data.sql already has id 1). Every table that points at a member
-- goes through the temporary table _member_map (old id -> new id). A member whose email already exists in
-- `members` (the owner) is not added again: the old id is mapped to the existing row.
--
-- NOT copied, on purpose (see the QUESTIONS at the bottom):
--   Oppdrag, OppdragMedlemmar, Oppdragsrepertoar (gigs: no tables in the new site yet), Tilbakemeldingar,
--   Authtokens, password_reset_tokens (login tokens; everyone logs in again), mainwp_* (WordPress), Bakgrunnar (empty),
--   view_* (views), Repertoar.Spotify / Repertoar.Youtube (no column), Achievements (now in api/_lib/achievements.php).

USE `armeriddereno05`;

SET NAMES utf8mb4;

-- SAFETY: never in the old live site's database.
SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() IN ('armeriddere', 'armeriddere3'), (SELECT 1 UNION SELECT 2), 1);
-- SAFETY: the old tables must be here (step 1) and 010 must have run.
SET @STOP_old_tables_missing_load_old_data_first = IF(
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME IN ('Medlemmar','app_users','Eigenøving','MedlemmarSongar','MedlemmarAchievements','Achievements',
                        'Repertoar','RepertoarSongar','Øvingsplan','Resolusjonar','Bilete','Setup')) = 12, 1, (SELECT 1 UNION SELECT 2));
SET @STOP_run_010_first = IF((SELECT COUNT(*) FROM songs) > 0, 1, (SELECT 1 UNION SELECT 2));

-- ==================== Choices you can change (see QUESTIONS at the bottom) ====================
SET @default_rank     = 'ridder';   -- the old site had no rank. aspirant|knekt|ridder|ridder_1st_class|kommandorridder|storridder
SET @permitert_status = 'former';   -- old status "permitert" (on leave) has no new value. 'active' or 'former'

-- ==================== Members ====================
-- Old login data is in app_users, the profile in Medlemmar. They are joined on email. Everything is converted to
-- utf8mb4 first, because Medlemmar has latin1 columns (mixing collations would fail).

CREATE TEMPORARY TABLE _m AS
SELECT ID AS old_id,
       LOWER(TRIM(CONVERT(Epost USING utf8mb4))) COLLATE utf8mb4_unicode_ci AS email,
       CONVERT(TRIM(Fornamn) USING utf8mb4)      COLLATE utf8mb4_unicode_ci AS first_name,
       CONVERT(TRIM(Etternamn) USING utf8mb4)    COLLATE utf8mb4_unicode_ci AS last_name,
       CONVERT(TRIM(Stemmegruppe) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS voice,
       CONVERT(TRIM(Status) USING utf8mb4)       COLLATE utf8mb4_unicode_ci AS status,
       CONVERT(Profilbilete USING utf8mb4)       COLLATE utf8mb4_unicode_ci AS image_file,
       VisStreak AS show_streak, VisSongar AS show_songs, VisAchievements AS show_achievements, `ØnskjerEpost` AS wants_email,
       (HarAdminTilgang + 0) AS is_admin,
       CONVERT(password_hash USING utf8mb4)      COLLATE utf8mb4_unicode_ci AS password_hash,
       Oppretta AS created_at
FROM Medlemmar;

CREATE TEMPORARY TABLE _u AS
SELECT id AS old_user_id,
       LOWER(TRIM(CONVERT(email USING utf8mb4))) COLLATE utf8mb4_unicode_ci AS email,
       CONVERT(TRIM(fornamn) USING utf8mb4)      COLLATE utf8mb4_unicode_ci AS first_name,
       CONVERT(TRIM(etternamn) USING utf8mb4)    COLLATE utf8mb4_unicode_ci AS last_name,
       CONVERT(TRIM(stemmegruppe) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS voice,
       CONVERT(TRIM(status) USING utf8mb4)       COLLATE utf8mb4_unicode_ci AS status,
       CONVERT(profilbilete USING utf8mb4)       COLLATE utf8mb4_unicode_ci AS image_file,
       vis_streak AS show_streak, vis_songar AS show_songs, vis_achievements AS show_achievements, `ønskjer_epost` AS wants_email,
       CONVERT(password_hash USING utf8mb4)      COLLATE utf8mb4_unicode_ci AS password_hash,
       created_at, last_login
FROM app_users;

-- One row per person: Medlemmar first (profile), app_users fills in (login, last login), and app_users rows
-- that have no Medlemmar row are added too (they can log in today).
CREATE TEMPORARY TABLE _src AS
SELECT m.old_id,
       COALESCE(NULLIF(m.email, ''), u.email, CONCAT('no-email-', m.old_id, '@invalid.example')) AS email,
       COALESCE(NULLIF(m.first_name, ''), u.first_name) AS first_name,
       COALESCE(NULLIF(m.last_name, ''), u.last_name)   AS last_name,
       COALESCE(NULLIF(m.voice, ''), u.voice)           AS voice,
       COALESCE(NULLIF(m.status, ''), u.status)         AS status,
       CASE WHEN m.image_file IS NOT NULL AND m.image_file <> 'ukjend_ridder.png' THEN m.image_file
            ELSE COALESCE(NULLIF(u.image_file, ''), m.image_file, 'ukjend_ridder.png') END AS image_file,
       m.show_streak, m.show_songs, m.show_achievements, m.wants_email, m.is_admin,
       -- only a real bcrypt hash (from password_hash()) is kept; anything else = NULL = "Glemt passord"
       CASE WHEN u.password_hash LIKE '$2y$%' THEN u.password_hash
            WHEN m.password_hash LIKE '$2y$%' THEN m.password_hash END AS password_hash,
       COALESCE(m.created_at, u.created_at) AS created_at, u.last_login
FROM _m m
LEFT JOIN _u u ON u.email = m.email AND m.email <> ''
UNION ALL
SELECT NULL, u.email, u.first_name, u.last_name, u.voice, u.status,
       COALESCE(NULLIF(u.image_file, ''), 'ukjend_ridder.png'),
       u.show_streak, u.show_songs, u.show_achievements, u.wants_email, 0,
       CASE WHEN u.password_hash LIKE '$2y$%' THEN u.password_hash END,
       u.created_at, u.last_login
FROM _u u
WHERE NOT EXISTS (SELECT 1 FROM _m m WHERE m.email = u.email);

-- A value with no mapping must not be guessed. Status is NOT NULL, so an unknown status stops the script. The voice group may
-- be empty in the new database, so an unknown NON-empty voice value is stopped here on purpose (empty stays empty).
SET @STOP_unknown_voice_group_value = IF(
  (SELECT COUNT(*) FROM _src WHERE NULLIF(voice, '') IS NOT NULL AND voice NOT IN ('1.Tenor', '2.Tenor', '1.Bass', '2.Bass', 'Dirigent')) = 0,
  1, (SELECT 1 UNION SELECT 2));

INSERT INTO members
  (created_at, last_login, email, password_hash, first_name, last_name, voice_group, status, `rank`, roles,
   joined_year, joined_term, email_level, show_public, show_streak, show_songs, show_achievements, image_file)
SELECT COALESCE(s.created_at, NOW()), s.last_login, s.email, s.password_hash, s.first_name, s.last_name,
       CASE s.voice WHEN '1.Tenor' THEN 'T1' WHEN '2.Tenor' THEN 'T2' WHEN '1.Bass' THEN 'B1' WHEN '2.Bass' THEN 'B2'
                    WHEN 'Dirigent' THEN 'DIR' END,
       CASE s.status WHEN 'aktiv' THEN 'active' WHEN 'styret' THEN 'active' WHEN 'yppcom' THEN 'former'
                     WHEN 'permitert' THEN @permitert_status END,
       @default_rank,
       IF(IFNULL(s.is_admin, 0) = 1, '["admin"]', '[]'),
       YEAR(COALESCE(s.created_at, NOW())),
       IF(MONTH(COALESCE(s.created_at, NOW())) >= 7, 'autumn', 'spring'),
       IF(IFNULL(s.wants_email, 1) = 1, 'all', 'important'),
       1, IFNULL(s.show_streak, 0), IFNULL(s.show_songs, 0), IFNULL(s.show_achievements, 0), s.image_file
FROM _src s
WHERE NOT EXISTS (SELECT 1 FROM members x WHERE x.email = s.email);

CREATE TEMPORARY TABLE _member_map (old_id int(11) NOT NULL PRIMARY KEY, new_id int(11) NOT NULL);
INSERT INTO _member_map (old_id, new_id)
SELECT s.old_id, x.id FROM _src s JOIN members x ON x.email = s.email WHERE s.old_id IS NOT NULL;

-- The no-email placeholder was only needed to link the rows above. A member without an email has an EMPTY email.
UPDATE members SET email = NULL WHERE email LIKE 'no-email-%@invalid.example';

-- ==================== Practice ====================
-- Minutes outside 1..600 break the new CHECK. 0 or less is skipped, more than 600 is cut to 600 (counted at the bottom).
INSERT INTO practice_logs (created_at, member_id, date, minutes)
SELECT e.Registrert, mm.new_id, DATE(e.Registrert), LEAST(e.Minutt, 600)
FROM `Eigenøving` e
JOIN _member_map mm ON mm.old_id = e.Medlem_ID
WHERE e.Minutt >= 1;

INSERT INTO practice_plans (created_at, date, title, description)
SELECT p.Oppretta, p.Dato, COALESCE(NULLIF(TRIM(p.`Øvingsnamn`), ''), 'Øving'),
       NULLIF(CONCAT_WS('\n\n', NULLIF(TRIM(p.Info), ''), CONCAT('Oppsummering: ', NULLIF(TRIM(p.Oppsummering), ''))), '')
FROM `Øvingsplan` p
WHERE p.Dato IS NOT NULL;

-- Practice competition: one row if the old Setup has both dates.
INSERT INTO practice_competitions (name, start_date, end_date)
SELECT 'Øvingskonkurranse', `ØvingskonkurranseStarter`, `ØvingskonkurranseSlutter`
FROM Setup
WHERE `ØvingskonkurranseStarter` IS NOT NULL AND `ØvingskonkurranseSlutter` IS NOT NULL
  AND `ØvingskonkurranseStarter` <= `ØvingskonkurranseSlutter`;

-- ==================== Song knowledge ====================
-- Sparse table: only rows that mean something (knowledge > 0 or favourite). "Nei" = 0, "Nja" = 1 (a little), "Ja" = 2.
INSERT INTO member_songs (created_at, member_id, song_id, knowledge, is_favorite)
SELECT MIN(ms.Oppretta), mm.new_id, ms.Song_ID,
       MAX(CASE ms.Songkunnskap WHEN 'Ja' THEN 2 WHEN 'Nja' THEN 1 ELSE 0 END),
       MAX(IF(ms.Favorisert = 1, 1, 0))
FROM MedlemmarSongar ms
JOIN _member_map mm ON mm.old_id = ms.Medlem_ID
WHERE ms.Song_ID IN (SELECT id FROM songs)
  AND (ms.Songkunnskap IN ('Ja', 'Nja') OR ms.Favorisert = 1)
GROUP BY mm.new_id, ms.Song_ID;

-- ==================== Repertoire ====================
INSERT INTO repertoires (id, created_at, name, is_visible, sort_order)
SELECT ID, Oppretta, TRIM(Namn), IFNULL(Synleg, 0), ID FROM Repertoar;

-- The old link table has no order: the order the songs were added (old link id) is kept.
INSERT INTO repertoire_songs (created_at, repertoire_id, song_id, sort_order)
SELECT MIN(rs.Oppretta), rs.Repertoar_ID, rs.Song_ID, ROW_NUMBER() OVER (PARTITION BY rs.Repertoar_ID ORDER BY MIN(rs.ID))
FROM RepertoarSongar rs
WHERE rs.Repertoar_ID IN (SELECT id FROM repertoires) AND rs.Song_ID IN (SELECT id FROM songs)
GROUP BY rs.Repertoar_ID, rs.Song_ID;

-- ==================== Documents and look ====================
INSERT INTO resolutions (created_at, year, term, text, wiki_url)
SELECT Oppretta, `År`,
       CASE Semester WHEN 'vår' THEN 'spring' WHEN 'høst' THEN 'autumn' WHEN 'haust' THEN 'autumn' END,
       TRIM(Resolusjon), COALESCE(NULLIF(TRIM(WikiURL), ''), '')
FROM Resolusjonar;

-- Login backgrounds = the old pictures marked ErLoginBilete. The file names are relative to storage/images/backgrounds/
-- (copy the files there, see MIGRATION.md step 6). The other Bilete rows were gig pictures: not copied.
INSERT INTO login_backgrounds (created_at, file, is_active)
SELECT Oppretta, TRIM(Filnamn), 1 FROM Bilete WHERE ErLoginBilete = 1 AND TRIM(Filnamn) <> '';

-- ==================== Achievements ====================
-- The new site keeps titles in the code. The old title is matched to the new key by title.
CREATE TEMPORARY TABLE _achievement_keys (title varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL, akey varchar(64) NOT NULL);
INSERT INTO _achievement_keys (title, akey) VALUES
  ('Humble beginnings', 'practice_total_60'),
  ('Singing in the shade', 'practice_total_300'),
  ('Millennium', 'practice_total_1000'),
  ('Øvd i en hel dag', 'practice_total_1_day'),
  ('Take 5', 'practice_streak_5'),
  ('Take 11', 'practice_streak_11'),
  ('Halvhalvtres', 'practice_streak_30'),
  ('MARaton', 'practice_streak_42'),
  ('69', 'practice_streak_69'),
  ('Rota til alt godt', 'songs_known_24'),
  ('De Drager Lå', 'songs_known_56'),
  ('Til Märk hur og forbi', 'songs_known_80'),
  ('Centurion', 'songs_known_100'),
  ('Klippen', 'songs_known_150'),
  ('Veni, midi, vici', 'songs_known_200');

INSERT IGNORE INTO member_achievements (created_at, member_id, achievement_key)
SELECT ma.`OppnåddDato`, mm.new_id, k.akey
FROM MedlemmarAchievements ma
JOIN Achievements a ON a.ID = ma.Achievement_ID
JOIN _achievement_keys k ON k.title = CONVERT(TRIM(a.Tittel) USING utf8mb4) COLLATE utf8mb4_unicode_ci
JOIN _member_map mm ON mm.old_id = ma.Medlem_ID;

-- ==================== Report ====================
SELECT 'members'          AS what, (SELECT COUNT(*) FROM members)          AS n UNION ALL
SELECT 'practice_logs',            (SELECT COUNT(*) FROM practice_logs) UNION ALL
SELECT 'practice_plans',           (SELECT COUNT(*) FROM practice_plans) UNION ALL
SELECT 'member_songs',             (SELECT COUNT(*) FROM member_songs) UNION ALL
SELECT 'repertoires',              (SELECT COUNT(*) FROM repertoires) UNION ALL
SELECT 'repertoire_songs',         (SELECT COUNT(*) FROM repertoire_songs) UNION ALL
SELECT 'resolutions',              (SELECT COUNT(*) FROM resolutions) UNION ALL
SELECT 'login_backgrounds',        (SELECT COUNT(*) FROM login_backgrounds) UNION ALL
SELECT 'member_achievements',      (SELECT COUNT(*) FROM member_achievements);

-- Old rows that were cut or left out. Each number needs an explanation in .info/MIGRATION.md.
SELECT 'practice rows cut to 600 min'        AS what, COUNT(*) AS n FROM `Eigenøving` WHERE Minutt > 600 UNION ALL
SELECT 'practice rows skipped (< 1 min)',             COUNT(*) FROM `Eigenøving` WHERE Minutt < 1 UNION ALL
SELECT 'practice rows with unknown member',           COUNT(*) FROM `Eigenøving` e WHERE NOT EXISTS (SELECT 1 FROM _member_map m WHERE m.old_id = e.Medlem_ID) UNION ALL
SELECT 'members with no email (empty)',               COUNT(*) FROM members WHERE email IS NULL UNION ALL
SELECT 'members with a kept password hash',           COUNT(*) FROM members WHERE password_hash IS NOT NULL UNION ALL
SELECT 'names that look broken (Ã)',                  COUNT(*) FROM members WHERE first_name COLLATE utf8mb4_bin LIKE '%Ã%' OR last_name COLLATE utf8mb4_bin LIKE '%Ã%';

-- Old achievements that found no new key (their members lose them). Expected: the ones not in api/_lib/achievements.php.
SELECT a.Tittel AS old_achievement_without_new_key, COUNT(ma.ID) AS members_who_had_it
FROM Achievements a
LEFT JOIN _achievement_keys k ON k.title = CONVERT(TRIM(a.Tittel) USING utf8mb4) COLLATE utf8mb4_unicode_ci
LEFT JOIN MedlemmarAchievements ma ON ma.Achievement_ID = a.ID
WHERE k.akey IS NULL
GROUP BY a.ID, a.Tittel;

-- ==================== QUESTIONS (decide, then change the top of this file and re-run on a fresh database) ====================
--  1. Rank. The old site had none. Everybody gets @default_rank. The board sets the real ranks in Admin > Medlemmer.
--  2. Semester joined. Guessed from the date the old row was created. If that was the day the old app started,
--     many members will have the same semester: check, and fix in Admin.
--  3. Left semester (left_year/left_term) is empty for former members. Unknown in the old data.
--  4. Status "permitert" (2 members): @permitert_status at the top.
--  5. Status "styret" (6-8 members) becomes active with NO role. Only HarAdminTilgang gives "admin". Board members who
--     need Admin or Note Admin must be given it in Admin > Medlemmer. "dev" was in the old code but not in the data.
--  6. Gigs (Oppdrag 376, OppdragMedlemmar 11127, Oppdragsrepertoar 124) are NOT copied: the new site has no gig
--     tables. Archive them (CSV export of the three tables) or build the feature, before the old database is deleted.
--  7. Repertoar.Spotify / Youtube links are dropped (no column). The new table could get a links column.
--  8. Phone numbers: none in the old data.
--  9. Old password hashes are kept only when they start with $2y$. The rest must use "Glemt passord".
--
-- When everything looks right, the copied old tables can go (the live site still has its own):
-- DROP TABLE Medlemmar, app_users, `Eigenøving`, MedlemmarSongar, MedlemmarAchievements, Achievements, Repertoar,
--   RepertoarSongar, `Øvingsplan`, Resolusjonar, Bilete, Setup, Oppdrag, OppdragMedlemmar, Oppdragsrepertoar;
