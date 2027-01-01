-- 017_optional_member_fields.sql — email, voice group and joined semester may be empty on a member.
--
-- Why: the member lists from the old site have people without an email, a voice group or a known start.
-- They are kept as they are (empty stays empty) instead of getting made-up values.
--
-- Run ONCE on a database made with an OLDER 001_schema.sql. Safe to run again (the same change twice changes nothing).
-- Paste in the Domeneshop database browser (SQL) and run.
--
-- What changes on members:
--   email        NULL allowed. The unique key stays: MariaDB allows many NULLs, but one address only once.
--                The app must save "no email" as NULL, never as '' (two '' would clash).
--   voice_group  NULL allowed (= not known).
--   joined_year, joined_term  NULL allowed (= not known).

USE `armeriddereno05`;

SET NAMES utf8mb4;

-- SAFETY: never run this in the old live site's database.
SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() IN ('armeriddere', 'armeriddere3'), (SELECT 1 UNION SELECT 2), 1);

ALTER TABLE members
  MODIFY email        varchar(255) NULL,
  MODIFY voice_group  enum('T1','T2','B1','B2','DIR') NULL,
  MODIFY joined_year  smallint NULL,
  MODIFY joined_term  enum('spring','autumn') NULL;

-- Any '' that got in earlier becomes NULL.
UPDATE members SET email = NULL WHERE email = '';
