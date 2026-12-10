-- 014_dirigent_voice_group.sql — a member can be "Dirigent" instead of a voice group.
--
-- Run ONCE on a database made with an OLDER 001_schema.sql (before 2026-12-10). A database made with the current
-- 001_schema.sql already has the new value: then run nothing.
-- Paste in the Domeneshop database browser (SQL) and run.
--
-- What changes:
--   members.voice_group gets the value 'DIR' (shown as "Dirigent"). Set in Admin > Medlemmer > Stemmegruppe.
--   The public Medlemmer page shows these members under Dirigent; song knowledge per voice leaves them out.

USE `armeriddereno05`;

SET NAMES utf8mb4;

-- SAFETY: never run this in the old live site's database.
SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() = 'armeriddere', (SELECT 1 UNION SELECT 2), 1);

ALTER TABLE members
  MODIFY COLUMN voice_group enum('T1','T2','B1','B2','DIR') NOT NULL;
