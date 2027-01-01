-- 019_old_achievements.sql — copies who earned which achievement on the old site, for ALL 29 old achievements.
-- Run ONCE, after 011 and the CSV import, while the old tables Medlemmar, Achievements and MedlemmarAchievements
-- still exist in this database. It is safe to run again (INSERT IGNORE). Paste in the SQL tab of phpMyAdmin.
--
-- The old achievement id is mapped to the key in api/_lib/achievements.php (the old ids are in the comments there).
-- The old member is found in the new members table by email, otherwise by first + last name (each must match ONE member).
-- Old members that cannot be found are counted at the bottom; their achievements are not copied.

USE `armeriddereno05`;

SET NAMES utf8mb4;

SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() IN ('armeriddere', 'armeriddere3'), (SELECT 1 UNION SELECT 2), 1);

CREATE TEMPORARY TABLE _achievement_ids (old_id int NOT NULL PRIMARY KEY, akey varchar(64) NOT NULL);
INSERT INTO _achievement_ids (old_id, akey) VALUES
  (1,  'songs_known_150'),
  (2,  'song_saltarelle'),
  (3,  'song_lindisfarne'),
  (4,  'song_fokk_gult'),
  (5,  'songs_known_56'),
  (6,  'genre_drinking_songs'),
  (7,  'songs_known_100'),
  (8,  'genre_national_romantic'),
  (9,  'songs_echo_of_srais'),
  (10, 'songs_sexy_sax'),
  (11, 'songs_known_24'),
  (13, 'songs_known_200'),
  (14, 'genre_bellman'),
  (15, 'songs_mr_worldwide'),
  (16, 'genre_seduction_songs'),
  (18, 'songs_tour_de_uka'),
  (19, 'songs_known_80'),
  (20, 'genre_shanties'),
  (21, 'song_yppersteriddernes_vise'),
  (22, 'practice_total_60'),
  (23, 'practice_total_300'),
  (24, 'practice_total_1000'),
  (25, 'practice_streak_5'),
  (26, 'practice_streak_11'),
  (27, 'practice_streak_42'),
  (28, 'practice_streak_30'),
  (29, 'practice_early_bird'),
  (30, 'practice_night_watch'),
  (31, 'practice_streak_69');

-- Old member id -> new member id. By email first, then by name when exactly one member has that name.
CREATE TEMPORARY TABLE _old_member_map (old_id int NOT NULL PRIMARY KEY, new_id int NOT NULL);

INSERT INTO _old_member_map (old_id, new_id)
SELECT o.ID, MIN(m.id)
FROM Medlemmar o
JOIN members m ON m.email = LOWER(TRIM(CONVERT(o.Epost USING utf8mb4))) COLLATE utf8mb4_unicode_ci
WHERE TRIM(IFNULL(o.Epost, '')) <> ''
GROUP BY o.ID
HAVING COUNT(DISTINCT m.id) = 1;

INSERT INTO _old_member_map (old_id, new_id)
SELECT o.ID, MIN(m.id)
FROM Medlemmar o
JOIN members m ON m.first_name = CONVERT(TRIM(o.Fornamn) USING utf8mb4) COLLATE utf8mb4_unicode_ci
              AND m.last_name  = CONVERT(TRIM(o.Etternamn) USING utf8mb4) COLLATE utf8mb4_unicode_ci
WHERE o.ID NOT IN (SELECT old_id FROM _old_member_map)
GROUP BY o.ID
HAVING COUNT(DISTINCT m.id) = 1;

INSERT IGNORE INTO member_achievements (created_at, member_id, achievement_key)
SELECT ma.`OppnåddDato`, mm.new_id, k.akey
FROM MedlemmarAchievements ma
JOIN _achievement_ids k ON k.old_id = ma.Achievement_ID
JOIN _old_member_map mm ON mm.old_id = ma.Medlem_ID;

-- ==================== Report ====================
SELECT 'old achievement rows'                         AS what, COUNT(*) AS n FROM MedlemmarAchievements UNION ALL
SELECT 'old rows with an achievement id without a key',          COUNT(*) FROM MedlemmarAchievements ma WHERE ma.Achievement_ID NOT IN (SELECT old_id FROM _achievement_ids) UNION ALL
SELECT 'old rows whose member was not found',                    COUNT(*) FROM MedlemmarAchievements ma WHERE ma.Medlem_ID NOT IN (SELECT old_id FROM _old_member_map) UNION ALL
SELECT 'member_achievements now',                                COUNT(*) FROM member_achievements;

-- The old members that were not found (id only; look them up in the old table). These are the ones to merge by hand.
SELECT o.ID AS old_member_id_not_found, COUNT(ma.ID) AS achievements
FROM Medlemmar o LEFT JOIN MedlemmarAchievements ma ON ma.Medlem_ID = o.ID
WHERE o.ID NOT IN (SELECT old_id FROM _old_member_map)
GROUP BY o.ID HAVING COUNT(ma.ID) > 0;
