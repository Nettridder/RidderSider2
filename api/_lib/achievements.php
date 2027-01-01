<?php
/* All achievements live HERE, in code. Nothing about them is stored in the database except WHO has earned
   which one (table member_achievements: member_id + achievement_key).

   Add an achievement:   1. add an entry to ACHIEVEMENTS below   2. add its `if` in a check_achievements_after_* function.
   Change title, description, image or secret: edit the entry. Only a developer does this; admins cannot.
   NEVER change or reuse a `key`: it is the id stored in member_achievements. The order here is the display order.

   `image` = file name from the old site's utils/img/achievements/ (copy the folder to storage/images/achievements/).
   The old site's numeric id is in the comment on each entry. db/migrations/019_old_achievements.sql maps old id -> key.

   trigger_event is only a label in the admin page: practice_logged | song_knowledge_updated. */

const ACHIEVEMENTS = [
  // Total minutes of practice.
  ['key' => 'practice_total_60',   'title' => 'Humble beginnings',     'description' => 'Øv 60 minutter totalt.',                 'image' => 'Humble_Beginnings.png',     'trigger_event' => 'practice_logged', 'is_secret' => false], // old 22
  ['key' => 'practice_total_300',  'title' => 'Singing in the shade',  'description' => 'Øv 300 minutter totalt.',                'image' => 'Singing_in_the_shade.png',  'trigger_event' => 'practice_logged', 'is_secret' => false], // old 23
  ['key' => 'practice_total_1000', 'title' => 'Millennium',            'description' => 'Øv 1000 minutter totalt.',               'image' => 'Millennium.png',            'trigger_event' => 'practice_logged', 'is_secret' => false], // old 24
  ['key' => 'practice_total_1_day', 'title' => 'Øvd i en hel dag',     'description' => 'Registrert til sammen 24 timer egenøving.', 'image' => 'standardillustrasjon.png', 'trigger_event' => 'practice_logged', 'is_secret' => false],

  // Days of practice in a row.
  ['key' => 'practice_streak_5',   'title' => 'Take 5',                'description' => 'Øv fem dagar på rad.',                   'image' => 'Take_5.png',                'trigger_event' => 'practice_logged', 'is_secret' => false], // old 25
  ['key' => 'practice_streak_11',  'title' => 'Take 11',               'description' => 'Øv elleve dagar på rad.',                'image' => 'Take_11.png',               'trigger_event' => 'practice_logged', 'is_secret' => false], // old 26
  ['key' => 'practice_streak_30',  'title' => 'Halvhalvtres',          'description' => 'Øv 30 dagar på rad.',                    'image' => 'halvhalvtres.png',          'trigger_event' => 'practice_logged', 'is_secret' => false], // old 28
  ['key' => 'practice_streak_42',  'title' => 'MARaton',               'description' => 'Øv førtito dagar på rad.',               'image' => 'MARaton.png',               'trigger_event' => 'practice_logged', 'is_secret' => false], // old 27
  ['key' => 'practice_streak_69',  'title' => '69',                    'description' => 'Øv sekstini dagar på rad.',              'image' => '69.png',                    'trigger_event' => 'practice_logged', 'is_secret' => false], // old 31

  // Time of day when the practice is registered (Oslo time).
  ['key' => 'practice_early_bird',   'title' => 'The early bird...person', 'description' => 'Registrer ei øving mellom klokka 04 og 08 på morgonen.', 'image' => 'Early_birdperson.png', 'trigger_event' => 'practice_logged', 'is_secret' => false], // old 29
  ['key' => 'practice_night_watch',  'title' => 'The Nights Watch',        'description' => 'Registrer ei øving mellom klokka 23 og 04 på natta.',   'image' => 'Nights_watch.png',    'trigger_event' => 'practice_logged', 'is_secret' => false], // old 30

  // Songs learned (knowledge "Kjent").
  ['key' => 'songs_known_24',      'title' => 'Rota til alt godt',     'description' => 'Lær 24 songar.',                         'image' => '24.png',                    'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 11
  ['key' => 'songs_known_56',      'title' => 'De Drager Lå',          'description' => 'Lær 56 songar.',                         'image' => 'drageskip.png',             'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 5
  ['key' => 'songs_known_80',      'title' => 'Til Märk hur og forbi', 'description' => 'Lær 80 songar.',                         'image' => 'mercury.png',               'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 19
  ['key' => 'songs_known_100',     'title' => 'Centurion',             'description' => 'Lær 100 songar.',                        'image' => 'centurion.png',             'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 7
  ['key' => 'songs_known_150',     'title' => 'Klippen',               'description' => 'Lær 150 songar.',                        'image' => 'klippe.png',                'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 1
  ['key' => 'songs_known_200',     'title' => 'Veni, midi, vici',      'description' => 'Lær 200 songar.',                        'image' => 'veni_midi_vici.png',        'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 13

  // Ten known songs in one genre (genre names in the genres table).
  ['key' => 'genre_drinking_songs',  'title' => 'En øl i handa',                  'description' => 'Lær ti songar i sjangeren Drikkeviser.',        'image' => 'beer.png',             'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 6
  ['key' => 'genre_bellman',         'title' => 'Supa, dricka, og ha sin flicka', 'description' => 'Lær ti Bellman-songar.',                        'image' => 'bellman.png',          'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 14
  ['key' => 'genre_seduction_songs', 'title' => 'Kunsten at bedåre',              'description' => 'Lær ti songar i sjangeren Bedåringssongar.',    'image' => 'aladdin.png',          'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 16
  ['key' => 'genre_shanties',        'title' => 'Leave her, Jolsrud, leave her',  'description' => 'Lær ti songar i sjangeren Shanties.',           'image' => 'shanties.png',         'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 20
  ['key' => 'genre_national_romantic', 'title' => 'Nasjonalromantikk 101',        'description' => 'Lær ti songar i sjangeren Nasjonalromantikk.',  'image' => 'nasjonalromantikk.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 8

  // A set of songs.
  ['key' => 'songs_tour_de_uka',   'title' => 'Tour de UKA',           'description' => 'Lær alle åtte UKA-songane: Så Rå, Slem, Poker Face, En Kjærlighetssang, The Call, Hårsår, Fly on the Wings of Love og Kose seg.', 'image' => 'UKA.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 18
  ['key' => 'songs_mr_worldwide',  'title' => 'Mr. Worldwide',         'description' => 'Lær alle fire: Lasinkuultava Laulu, Loch Lomond, Heyr himna og Rocky Road.', 'image' => 'worldwide.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 15
  ['key' => 'songs_echo_of_srais', 'title' => 'Echo of SRAIS',         'description' => 'Lær ti av dei 15 songane skrivne av A. Sinding.', 'image' => 'sinding_briller.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 9
  ['key' => 'songs_sexy_sax',      'title' => 'Sexy Sax',              'description' => 'Lær tjue av dei 28 songane arrangerte av J. Saxegaard.', 'image' => 'sexysax.png', 'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 10

  // One particular song (song ids are the same as on the old site).
  ['key' => 'song_saltarelle',     'title' => 'Venez venez, bitch!',   'description' => 'Lær Saltarelle.',                        'image' => 'venezvenez.png',            'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 2
  ['key' => 'song_lindisfarne',    'title' => 'Friend of Snow',        'description' => 'Lær Lindisfarne.',                       'image' => 'lindisfarne.png',           'trigger_event' => 'song_knowledge_updated', 'is_secret' => false], // old 3
  ['key' => 'song_fokk_gult',      'title' => 'Ridekurskompetanse',    'description' => 'Lær Føkk Gult.',                         'image' => 'foekk_gult.png',            'trigger_event' => 'song_knowledge_updated', 'is_secret' => true],  // old 4
  ['key' => 'song_yppersteriddernes_vise', 'title' => 'Bedre før',     'description' => 'Lær Yppersteriddernes vise.',            'image' => 'pipe.png',                  'trigger_event' => 'song_knowledge_updated', 'is_secret' => true],  // old 21
];

/* Song ids (same as on the old site). */
const SONGS_UKA       = [435, 594, 660, 569, 670, 578, 574, 586];
const SONGS_WORLDWIDE = [530, 533, 534, 537];
const SONGS_SINDING   = [417, 424, 435, 569, 562, 567, 576, 577, 581, 583, 587, 594, 596, 597, 635];
const SONGS_SAXEGAARD = [404, 408, 413, 422, 430, 432, 439, 442, 458, 464, 466, 463, 467, 473, 474, 427, 528, 568, 564, 565, 572, 588, 591, 623, 643, 644, 646, 655];
const SINGLE_SONGS = [
  'song_saltarelle' => 536,
  'song_lindisfarne' => 539,
  'song_fokk_gult' => 634,
  'song_yppersteriddernes_vise' => 646,
];
/* Genre achievements: key => genre name pattern (LIKE) in the genres table. */
const GENRE_ACHIEVEMENTS = [
  'genre_drinking_songs' => 'Drikkeviser',
  'genre_bellman' => 'Bellman%',
  'genre_seduction_songs' => 'Bedåringssongar',
  'genre_shanties' => 'Shanties',
  'genre_national_romantic' => 'Nasjonalromantikk',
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

  // Time of day the practice is registered (the old site used the server clock; this uses Oslo time).
  $hour = (int) (new DateTime('now', new DateTimeZone('Europe/Oslo')))->format('G');
  if ($hour >= 4 && $hour < 8) give_achievement($memberId, 'practice_early_bird');          // The early bird...person
  if ($hour >= 23 || $hour < 4) give_achievement($memberId, 'practice_night_watch');        // The Nights Watch
}

/* How many of these songs (ids) the member knows ("Kjent"). */
function known_among_songs(int $memberId, array $songIds): int
{
  $marks = implode(',', array_fill(0, count($songIds), '?'));
  return (int) query("SELECT COUNT(*) FROM member_songs WHERE member_id = ? AND knowledge = 2 AND song_id IN ($marks)", array_merge([$memberId], array_map('intval', $songIds)))->fetchColumn();
}

/* How many songs in the genre (name matches the LIKE pattern) the member knows. */
function known_in_genre(int $memberId, string $namePattern): int
{
  return (int) query(
    'SELECT COUNT(DISTINCT ms.song_id) FROM member_songs ms
     JOIN song_genres sg ON sg.song_id = ms.song_id
     JOIN genres g ON g.id = sg.genre_id
     WHERE ms.member_id = ? AND ms.knowledge = 2 AND g.name LIKE ?',
    [$memberId, $namePattern]
  )->fetchColumn();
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

  // Ten songs in a genre.
  foreach (GENRE_ACHIEVEMENTS as $key => $pattern) {
    if (known_in_genre($memberId, $pattern) >= 10) give_achievement($memberId, $key);
  }

  // Sets of songs.
  if (known_among_songs($memberId, SONGS_UKA) === count(SONGS_UKA)) give_achievement($memberId, 'songs_tour_de_uka');
  if (known_among_songs($memberId, SONGS_WORLDWIDE) === count(SONGS_WORLDWIDE)) give_achievement($memberId, 'songs_mr_worldwide');
  if (known_among_songs($memberId, SONGS_SINDING) >= 10) give_achievement($memberId, 'songs_echo_of_srais');
  if (known_among_songs($memberId, SONGS_SAXEGAARD) >= 20) give_achievement($memberId, 'songs_sexy_sax');

  // One particular song.
  foreach (SINGLE_SONGS as $key => $songId) {
    if (known_among_songs($memberId, [$songId]) === 1) give_achievement($memberId, $key);
  }
}
