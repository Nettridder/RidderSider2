-- 013_voice_kind_and_favourite_voice.sql — for the playlist player (Noter: "Spill alle").
--
-- Run ONCE on a database made with an OLDER 001_schema.sql (before 2026-12-09). A database made with the current
-- 001_schema.sql already has the two new columns: then run only part 2 (the name clean-up) after 010_import_old.sql,
-- or nothing if 010 is run after this date (it cleans the names itself).
-- Paste in the Domeneshop database browser (SQL) and run.
--
-- What changes:
--   1. song_voice_files.kind: 'voice' (recorded singing) or 'midi'. The player looks for the same voice in the
--      same kind first, then the other kind.
--      member_songs gets favorite_voice_name + favorite_voice_kind: the voice a member always wants for that song.
--      Stored as name + kind, not a file id, because saving a song in Note Admin replaces all its sound file rows.
--   2. Voice names are cleaned to fixed names, so the player can match them across songs:
--      "1. tenor" / "Tenor 1" / "1T" -> 1.Tenor, "2. bass" -> 2.Bass, "mix" / "Miks" -> Mix, and so on.
--      "MIDI" in a name moves to kind = 'midi' ("2. tenor MIDI" -> 2.Tenor + midi). Other names (Baritone, Solo, ...)
--      stay as they are.

USE `armeriddereno05`;

SET NAMES utf8mb4;

-- SAFETY: never run this in the old live site's database.
SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() = 'armeriddere', (SELECT 1 UNION SELECT 2), 1);

-- ==================== 1. New columns ====================

ALTER TABLE song_voice_files
  ADD COLUMN IF NOT EXISTS kind enum('voice','midi') NOT NULL DEFAULT 'voice' AFTER name;

ALTER TABLE member_songs
  ADD COLUMN IF NOT EXISTS favorite_voice_name varchar(128) NULL AFTER is_favorite,
  ADD COLUMN IF NOT EXISTS favorite_voice_kind enum('voice','midi') NULL AFTER favorite_voice_name;

-- ==================== 2. Clean the voice names (same block is at the end of 010_import_old.sql) ====================

-- "MIDI" in the name -> kind midi, and the word leaves the name. A name that was only "MIDI" becomes Mix.
UPDATE song_voice_files
SET kind = 'midi',
    name = TRIM(REGEXP_REPLACE(name, '(?i)[\\s_()\\[\\]-]*midi[\\s_()\\[\\]-]*', ' '))
WHERE name LIKE '%midi%';
UPDATE song_voice_files SET name = 'Mix' WHERE name = '';

-- Fixed names: compare without dots, spaces and case.
UPDATE song_voice_files
SET name = CASE LOWER(REGEXP_REPLACE(name, '[^0-9A-Za-zÆØÅæøå]', ''))
  WHEN '1tenor' THEN '1.Tenor' WHEN 'tenor1' THEN '1.Tenor' WHEN '1t' THEN '1.Tenor' WHEN 't1' THEN '1.Tenor' WHEN 'førstetenor' THEN '1.Tenor'
  WHEN '2tenor' THEN '2.Tenor' WHEN 'tenor2' THEN '2.Tenor' WHEN '2t' THEN '2.Tenor' WHEN 't2' THEN '2.Tenor' WHEN 'andretenor' THEN '2.Tenor'
  WHEN '3tenor' THEN '3.Tenor' WHEN 'tenor3' THEN '3.Tenor' WHEN '3t' THEN '3.Tenor' WHEN 't3' THEN '3.Tenor' WHEN 'tredjetenor' THEN '3.Tenor'
  WHEN '1bass' THEN '1.Bass' WHEN 'bass1' THEN '1.Bass' WHEN '1bas' THEN '1.Bass' WHEN 'bas1' THEN '1.Bass' WHEN '1b' THEN '1.Bass' WHEN 'b1' THEN '1.Bass' WHEN 'førstebass' THEN '1.Bass'
  WHEN '2bass' THEN '2.Bass' WHEN 'bass2' THEN '2.Bass' WHEN '2bas' THEN '2.Bass' WHEN 'bas2' THEN '2.Bass' WHEN '2b' THEN '2.Bass' WHEN 'b2' THEN '2.Bass' WHEN 'andrebass' THEN '2.Bass'
  WHEN 'mix' THEN 'Mix' WHEN 'miks' THEN 'Mix' WHEN 'tutti' THEN 'Mix' WHEN 'alle' THEN 'Mix'
  ELSE name
END;

-- Shows the result: every name and kind, and how many files have it. Names that are not one of the fixed ones
-- (1.Tenor, 2.Tenor, 3.Tenor, 1.Bass, 2.Bass, Mix) are custom: fix them in Note Admin if they are a typo.
SELECT name, kind, COUNT(*) AS files FROM song_voice_files GROUP BY name, kind ORDER BY files DESC;
