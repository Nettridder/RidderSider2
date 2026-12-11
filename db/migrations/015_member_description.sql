-- 015_member_description.sql — members get a free-text description, shown on the public Medlemmer page.
--
-- Run ONCE on a database made with an OLDER 001_schema.sql (before 2026-12-11). Safe to run again:
-- the column is only added when it is missing.
-- Paste in the Domeneshop database browser (SQL) and run.
--
-- What changes:
--   members.description (text, NULL). Set in Admin > Medlemmer > Beskrivelse. Read by api/public.php.

USE `armeriddereno05`;

SET NAMES utf8mb4;

-- SAFETY: never run this in the old live site's database.
SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() = 'armeriddere', (SELECT 1 UNION SELECT 2), 1);

ALTER TABLE members
  ADD COLUMN IF NOT EXISTS description text NULL AFTER image_file;
