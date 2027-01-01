<?php
/* GET -> every table the logged-in member may see, in one response: {members: [...], songs: [...], ...}.

   The app loads this once per page and does all joins and filtering in JavaScript (Alpine store),
   exactly like it did with database.json. This file decides what is safe to send:
     - password_hash and the auth tables are never sent.
     - Repertoires: Note Admin ('noteadmin') gets all; active members the visible ones; former members (ypp.com.)
       only visible ones where "Skjult for ypp.com." (hidden_for_former) is off.
     - Secret songs (and their files, genres, knowledge rows) go to Note Admin and active members always.
       Former members only get them when the song is in a repertoire they get (see above). */

require __DIR__ . '/_lib/core.php';
require __DIR__ . '/_lib/auth.php';

require_method('GET');
$me = require_login();
$isNoteAdmin = has_role($me, 'noteadmin');
$isActive = ($me['status'] ?? '') === 'active';   // anything else counts as former (ypp.com.)

/* Which repertoires this member gets. Same rule as visibleRepertoires in app/js/global.js. */
$myRepertoires = $isNoteAdmin ? 'TRUE' : ($isActive ? 'r.is_visible = 1' : 'r.is_visible = 1 AND r.hidden_for_former = 0');

/* Same rule as canSeeSong() in app/js/global.js. */
$visibleSongs = ($isNoteAdmin || $isActive) ? 'SELECT id FROM songs' : (
  "SELECT s.id FROM songs s WHERE s.is_secret = 0
     OR EXISTS (SELECT 1 FROM repertoire_songs rs JOIN repertoires r ON r.id = rs.repertoire_id
                WHERE rs.song_id = s.id AND $myRepertoires)"
);

$tables = [
  'members' => 'SELECT * FROM members',
  'boards' => 'SELECT * FROM boards',
  'board_members' => 'SELECT * FROM board_members ORDER BY sort_order, id',
  'songs' => "SELECT * FROM songs WHERE id IN ($visibleSongs)",
  'song_voice_files' => "SELECT * FROM song_voice_files WHERE song_id IN ($visibleSongs)",
  'genres' => 'SELECT * FROM genres',
  'song_genres' => "SELECT * FROM song_genres WHERE song_id IN ($visibleSongs)",
  'member_songs' => "SELECT * FROM member_songs WHERE song_id IN ($visibleSongs)",
  'repertoires' => "SELECT r.* FROM repertoires r WHERE $myRepertoires",
  'repertoire_songs' => "SELECT rs.* FROM repertoire_songs rs JOIN repertoires r ON r.id = rs.repertoire_id
                         WHERE $myRepertoires AND rs.song_id IN ($visibleSongs)",
  'practice_plans' => 'SELECT * FROM practice_plans',
  'practice_logs' => 'SELECT * FROM practice_logs',
  'practice_competitions' => 'SELECT * FROM practice_competitions',
  'attendance' => 'SELECT * FROM attendance',
  'member_achievements' => 'SELECT * FROM member_achievements',
  'documents' => 'SELECT * FROM documents',
  'resolutions' => 'SELECT * FROM resolutions',
  'login_backgrounds' => 'SELECT * FROM login_backgrounds',
  'settings' => 'SELECT * FROM settings',
  'events' => 'SELECT * FROM events',
  // Sent and scheduled messages are for Admin only.
  'notifications' => has_role($me, 'admin') ? 'SELECT * FROM notifications' : 'SELECT * FROM notifications WHERE 1 = 0',
];

/* One table failing must not take the rest down: it is sent as an empty list and named in `_failed`,
   so the app can warn and everything that does not need that table keeps working. */
$data = [];
$failed = [];
foreach ($tables as $table => $sql) {
  $toClient = $table === 'members' ? 'member_for_client' : 'row_for_client';
  $rows = attempt(fn() => array_map($toClient, query($sql)->fetchAll()));
  if ($rows === null) $failed[] = $table;
  $data[$table] = $rows ?? [];
}

/* The achievements themselves are hard-coded in api/_lib/achievements.php (no database), so the list always
   shows even when the database part fails. Only who earned what (member_achievements) comes from the database. */
$achievements = attempt(function () {
  require_once __DIR__ . '/_lib/achievements.php';
  return achievements_for_client();
});
if ($achievements === null) $failed[] = 'achievements';
$data['achievements'] = $achievements ?? [];

$data['_failed'] = $failed;

json_out($data);
