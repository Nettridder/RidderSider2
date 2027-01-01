<?php
/* GET -> data for the public pages and the login page. No login needed, so only send what anyone may see.
   NEVER add email, phone, last_login or anything private here.

   {
     members:     active members with show_public = 1 (name, voice group, rank, image path),
     former_members: former members with show_public = 1 (same columns + the years they sang), newest first,
     board_positions: the latest board, member id -> its positions in board order ({"12": ["rittmester"]}),
     rittmester_phone: phone of the Rittmester on the latest board that has one (or null),
     login_backgrounds: image paths for the login page
   }
   (The carousel in the Book oss section has its own endpoint, api/carousel.php, which needs no database.) */

require __DIR__ . '/_lib/core.php';

require_method('GET');
header('Cache-Control: public, max-age=300');

$members = query(
  'SELECT id, first_name, last_name, voice_group, `rank`, image_file, `description`
   FROM members WHERE status = \'active\' AND show_public = 1
   ORDER BY first_name, last_name'
)->fetchAll();

$formerMembers = query(
  'SELECT id, first_name, last_name, voice_group, `rank`, image_file, joined_year, left_year, `description`
   FROM members WHERE status = \'former\' AND show_public = 1
   ORDER BY left_year IS NULL, left_year DESC, first_name, last_name'
)->fetchAll();

// The latest board (newest year; autumn after spring). One member can hold more than one position.
$boardPositions = [];
$seats = query(
  'SELECT bm.member_id, bm.position_key
   FROM board_members bm
   WHERE bm.board_id = (SELECT id FROM boards ORDER BY year DESC, term = \'autumn\' DESC LIMIT 1)
   ORDER BY bm.sort_order, bm.id'
)->fetchAll();
foreach ($seats as $seat) {
  if (!in_array($seat['position_key'], $boardPositions[$seat['member_id']] ?? [], true)) $boardPositions[$seat['member_id']][] = $seat['position_key'];
}

// The only phone number sent here, on purpose: the Rittmester is the choir's public contact (front page).
// The first Rittmester (lowest sort_order) of the latest board that has one, by year and term only
// (a board set up for a later year wins now).
$rittmesterPhone = query(
  'SELECT members.phone FROM board_members bm
   JOIN boards ON boards.id = bm.board_id
   JOIN members ON members.id = bm.member_id
   WHERE bm.position_key = \'rittmester\'
   ORDER BY boards.year DESC, boards.term = \'autumn\' DESC, bm.sort_order, bm.id LIMIT 1'
)->fetchColumn();

$backgrounds = query('SELECT file FROM login_backgrounds WHERE is_active = 1')->fetchAll(PDO::FETCH_COLUMN);

json_out([
  'members' => $members,
  'former_members' => $formerMembers,
  'board_positions' => (object) $boardPositions,
  'rittmester_phone' => trim((string) $rittmesterPhone) ?: null,
  'login_backgrounds' => $backgrounds,
]);
