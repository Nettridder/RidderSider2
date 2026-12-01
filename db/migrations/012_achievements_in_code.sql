-- 012_achievements_in_code.sql — achievements move into the code (api/_lib/achievements.php).
-- member_achievements now points to an achievement by its key (text) instead of achievements.id, and the
-- achievements table is dropped. Who has earned what is kept: the key is copied from the old table first.
--
-- Run ONCE on a database made with the OLD 001_schema.sql. A database made with the current 001_schema.sql
-- already has this: then skip this file.
-- Paste in the Domeneshop database browser (SQL) and run.

USE `armeriddereno05`;

SET NAMES utf8mb4;

-- SAFETY: never run this in the old live site's database.
SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() = 'armeriddere', (SELECT 1 UNION SELECT 2), 1);

-- 1. New column, filled from the old achievements table.
ALTER TABLE member_achievements ADD COLUMN achievement_key varchar(64) NULL AFTER member_id;

UPDATE member_achievements ma
  JOIN achievements a ON a.id = ma.achievement_id
  SET ma.achievement_key = a.`key`;

-- Must show 0. If not, stop here: the next steps would fail or lose rows.
SELECT COUNT(*) AS rows_without_key FROM member_achievements WHERE achievement_key IS NULL;

-- 2. Remove the link to the old table. The index on member_id for its foreign key is replaced in the same step.
ALTER TABLE member_achievements DROP FOREIGN KEY fk_member_achievements_achievement;

ALTER TABLE member_achievements
  DROP INDEX ix_member_achievements_achievement,
  DROP INDEX uq_member_achievements,
  DROP COLUMN achievement_id,
  MODIFY achievement_key varchar(64) NOT NULL,
  ADD UNIQUE KEY uq_member_achievements_key (member_id, achievement_key);

-- 3. The old table is no longer used: titles, descriptions and images are in the code now.
DROP TABLE achievements;

SELECT member_id, achievement_key, created_at FROM member_achievements ORDER BY created_at;
