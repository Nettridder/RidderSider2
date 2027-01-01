-- 018_board_members.sql — a board position can have more than one person in a semester.
--
-- Run ONCE on a database made with an OLDER 001_schema.sql (boards with <position>_id and <position>_number columns).
-- A database made with the new 001_schema.sql already has all of this: skip this file.
-- Paste in the Domeneshop database browser (SQL) and run.
--
-- What changes:
--   new table board_members (board_id, position_key, member_id, number, sort_order): one row per person.
--   the rows that are in boards.<position>_id / _number are copied into it.
--   the old columns on boards are dropped.

USE `armeriddereno05`;

SET NAMES utf8mb4;

-- SAFETY: never run this in the old live site's database.
SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() IN ('armeriddere', 'armeriddere3'), (SELECT 1 UNION SELECT 2), 1);
-- Stops here if the old columns are already gone (the file has been run before).
SET @STOP_already_done = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'boards' AND COLUMN_NAME = 'rittmester_id'), 1, (SELECT 1 UNION SELECT 2));

CREATE TABLE board_members (
  id            int(11)   NOT NULL AUTO_INCREMENT,
  created_at    timestamp NOT NULL DEFAULT current_timestamp(),
  updated_at    timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  created_by    int(11)   NULL,
  updated_by    int(11)   NULL,
  board_id      int(11)   NOT NULL,
  position_key  enum('rittmester','paragrafrytter','finansridder','noteridder','lagersjef','dirigent') NOT NULL,
  member_id     int(11)   NOT NULL,
  number        smallint  NULL,
  sort_order    smallint  NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_board_members (board_id, position_key, member_id),
  KEY ix_board_members_member (member_id),
  CONSTRAINT fk_board_members_board      FOREIGN KEY (board_id)   REFERENCES boards (id)  ON DELETE CASCADE,
  CONSTRAINT fk_board_members_member     FOREIGN KEY (member_id)  REFERENCES members (id) ON DELETE CASCADE,
  CONSTRAINT fk_board_members_created_by FOREIGN KEY (created_by) REFERENCES members (id) ON DELETE SET NULL,
  CONSTRAINT fk_board_members_updated_by FOREIGN KEY (updated_by) REFERENCES members (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO board_members (board_id, position_key, member_id, number) SELECT id, 'rittmester',     rittmester_id,     rittmester_number     FROM boards WHERE rittmester_id IS NOT NULL;
INSERT INTO board_members (board_id, position_key, member_id, number) SELECT id, 'paragrafrytter', paragrafrytter_id, paragrafrytter_number FROM boards WHERE paragrafrytter_id IS NOT NULL;
INSERT INTO board_members (board_id, position_key, member_id, number) SELECT id, 'finansridder',   finansridder_id,   finansridder_number   FROM boards WHERE finansridder_id IS NOT NULL;
INSERT INTO board_members (board_id, position_key, member_id, number) SELECT id, 'noteridder',     noteridder_id,     noteridder_number     FROM boards WHERE noteridder_id IS NOT NULL;
INSERT INTO board_members (board_id, position_key, member_id, number) SELECT id, 'lagersjef',      lagersjef_id,      lagersjef_number      FROM boards WHERE lagersjef_id IS NOT NULL;
INSERT INTO board_members (board_id, position_key, member_id, number) SELECT id, 'dirigent',       dirigent_id,       dirigent_number       FROM boards WHERE dirigent_id IS NOT NULL;

ALTER TABLE boards
  DROP FOREIGN KEY fk_boards_rittmester, DROP FOREIGN KEY fk_boards_paragrafrytter, DROP FOREIGN KEY fk_boards_finansridder,
  DROP FOREIGN KEY fk_boards_noteridder, DROP FOREIGN KEY fk_boards_lagersjef, DROP FOREIGN KEY fk_boards_dirigent;
ALTER TABLE boards
  DROP COLUMN rittmester_id,     DROP COLUMN rittmester_number,
  DROP COLUMN paragrafrytter_id, DROP COLUMN paragrafrytter_number,
  DROP COLUMN finansridder_id,   DROP COLUMN finansridder_number,
  DROP COLUMN noteridder_id,     DROP COLUMN noteridder_number,
  DROP COLUMN lagersjef_id,      DROP COLUMN lagersjef_number,
  DROP COLUMN dirigent_id,       DROP COLUMN dirigent_number;

SELECT 'boards' AS what, COUNT(*) AS n FROM boards UNION ALL SELECT 'board_members', COUNT(*) FROM board_members;
