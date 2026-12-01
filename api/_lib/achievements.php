<?php
/* All achievements live HERE, in code. Nothing about them is stored in the database except WHO has earned
   which one (table member_achievements: member_id + achievement_key).

   Add an achievement:   1. add an entry to ACHIEVEMENTS below   2. add its `if` in a check_achievements_after_* function.
   Change title, description, image or secret: edit the entry. Only a developer does this; admins cannot.
   NEVER change or reuse a `key`: it is the id stored in member_achievements. The order here is the display order.

   trigger_event is only a label in the admin page: practice_logged | song_knowledge_updated. */

const ACHIEVEMENTS = [
  // Total minutes of practice.
  ['key' => 'practice_total_60',   'title' => 'Humble beginnings',     'description' => 'Øv 60 minutter totalt.',                 'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],
  ['key' => 'practice_total_300',  'title' => 'Singing in the shade',  'description' => 'Øv 300 minutter totalt.',                'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],
  ['key' => 'practice_total_1000', 'title' => 'Millennium',            'description' => 'Øv 1000 minutter totalt.',               'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],
  ['key' => 'practice_total_1_day', 'title' => 'Øvd i en hel dag',     'description' => 'Registrert til sammen 24 timer egenøving.', 'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],

  // Days of practice in a row.
  ['key' => 'practice_streak_5',   'title' => 'Take 5',                'description' => 'Øv fem dagar på rad.',                   'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],
  ['key' => 'practice_streak_11',  'title' => 'Take 11',               'description' => 'Øv elleve dagar på rad.',                'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],
  ['key' => 'practice_streak_30',  'title' => 'Halvhalvtres',          'description' => 'Øv 30 dagar på rad.',                    'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],
  ['key' => 'practice_streak_42',  'title' => 'MARaton',               'description' => 'Øv førtito dagar på rad.',               'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],
  ['key' => 'practice_streak_69',  'title' => '69',                    'description' => 'Øv sekstini dagar på rad.',              'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],

  // Songs learned (knowledge "Kjent").
  ['key' => 'songs_known_24',      'title' => 'Rota til alt godt',     'description' => 'Lær 24 songar.',                         'image' => 'standardillustrasjon.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false],
  ['key' => 'songs_known_56',      'title' => 'De Drager Lå',          'description' => 'Lær 56 songar.',                         'image' => 'standardillustrasjon.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false],
  ['key' => 'songs_known_80',      'title' => 'Til Märk hur og forbi', 'description' => 'Lær 80 songar.',                         'image' => 'standardillustrasjon.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false],
  ['key' => 'songs_known_100',     'title' => 'Centurion',             'description' => 'Lær 100 songar.',                        'image' => 'standardillustrasjon.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false],
  ['key' => 'songs_known_150',     'title' => 'Klippen',               'description' => 'Lær 150 songar.',                        'image' => 'standardillustrasjon.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false],
  ['key' => 'songs_known_200',     'title' => 'Veni, midi, vici',      'description' => 'Lær 200 songar.',                        'image' => 'standardillustrasjon.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false],
];

/* The list as the browser gets it: `id` is the key, `sort_order` is the position in ACHIEVEMENTS. */
function achievements_for_client(): array
{
  $list = [];
  foreach (ACHIEVEMENTS as $index => $achievement) {
    $list[] = ['id' => $achievement['key'], 'sort_order' => $index + 1] + $achievement;
  }
  return $list;
}

function is_achievement_key(string $key): bool
{
  foreach (ACHIEVEMENTS as $achievement) {
    if ($achievement['key'] === $key) return true;
  }
  return false;
}

/* Gives the member the achievement with this key. Does nothing if they already have it.
   created_by stays NULL: the admin page shows that as "gitt automatisk". */
function give_achievement(int $memberId, string $key): void
{
  if (!is_achievement_key($key)) {
    error_log("[achievements] unknown key $key");
    return;
  }
  query('INSERT IGNORE INTO member_achievements (member_id, achievement_key) VALUES (?, ?)', [$memberId, $key]);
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
