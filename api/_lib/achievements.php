<?php
/* Achievements are hand-written, one block of code per achievement, added by a developer.
   There is no generic rule engine: each achievement has its own check, run at the moment its event happens.
   Add a new achievement = insert its row in `achievements` (key must match, see db/migrations/011_achievements.sql)
   + add an `if` below. */

/* Gives the member the achievement with this key. Does nothing if they already have it. */
function give_achievement(int $memberId, string $key): void
{
  query(
    'INSERT IGNORE INTO member_achievements (member_id, achievement_id, created_by, updated_by)
     SELECT ?, id, ?, ? FROM achievements WHERE `key` = ?',
    [$memberId, $memberId, $memberId, $key]
  );
}

/* Runs every time a member registers practice (save.php, table practice_logs, insert). */
function check_achievements_after_practice(int $memberId): void
{
  $totalMinutes = (int) query('SELECT COALESCE(SUM(minutes), 0) FROM practice_logs WHERE member_id = ?', [$memberId])->fetchColumn();

  // Total minutes.
  if ($totalMinutes >= 60) give_achievement($memberId, 'practice_total_60');                // Humble beginnings
  if ($totalMinutes >= 300) give_achievement($memberId, 'practice_total_300');              // Singing in the shade
  if ($totalMinutes >= 1000) give_achievement($memberId, 'practice_total_1000');            // Millennium
  if ($totalMinutes >= 1440) give_achievement($memberId, 'practice_total_1_day');           // Øvd i en hel dag

  // Days in a row, counted back from the newest practice day (the one just registered).
  $dates = query('SELECT DISTINCT date FROM practice_logs WHERE member_id = ? ORDER BY date DESC', [$memberId])->fetchAll(PDO::FETCH_COLUMN);
  $streak = 0;
  $expected = null;
  foreach ($dates as $date) {
    if ($expected !== null && $date !== $expected) break;
    $streak++;
    $expected = date('Y-m-d', strtotime("$date -1 day"));
  }

  if ($streak >= 5) give_achievement($memberId, 'practice_streak_5');                       // Take 5
  if ($streak >= 11) give_achievement($memberId, 'practice_streak_11');                     // Take 11
  if ($streak >= 30) give_achievement($memberId, 'practice_streak_30');                     // Halvhalvtres
  if ($streak >= 42) give_achievement($memberId, 'practice_streak_42');                     // MARaton
  if ($streak >= 69) give_achievement($memberId, 'practice_streak_69');                     // 69
}

/* Runs every time a member changes how well they know a song (save.php, table member_songs, insert or update).
   "Learned" = knowledge 2 (Kjent). */
function check_achievements_after_song_knowledge(int $memberId): void
{
  $known = (int) query('SELECT COUNT(*) FROM member_songs WHERE member_id = ? AND knowledge = 2', [$memberId])->fetchColumn();

  if ($known >= 24) give_achievement($memberId, 'songs_known_24');                          // Rota til alt godt
  if ($known >= 56) give_achievement($memberId, 'songs_known_56');                          // De Drager Lå
  if ($known >= 80) give_achievement($memberId, 'songs_known_80');                          // Til Märk hur og forbi
  if ($known >= 100) give_achievement($memberId, 'songs_known_100');                        // Centurion
  if ($known >= 150) give_achievement($memberId, 'songs_known_150');                        // Klippen
  if ($known >= 200) give_achievement($memberId, 'songs_known_200');                        // Veni, midi, vici
}
