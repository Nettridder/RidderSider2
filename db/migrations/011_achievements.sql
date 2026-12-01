-- 011_achievements.sql — the achievements. Run once on each database (after 001 + 002).
-- Each achievement's rule is hand-written in api/_lib/achievements.php. The `key` here must match the key used there.
-- Put the right database on the USE line first, like in 002_start_data.sql.

-- USE your_database_name;

-- New display order (the existing one moves after the shorter practice goals).
UPDATE achievements SET sort_order = 4 WHERE `key` = 'practice_total_1_day';

INSERT INTO achievements (`key`, title, description, image, trigger_event, is_secret, sort_order) VALUES
  ('practice_total_60',    'Humble beginnings',      'Øv 60 minutter totalt.',      'standardillustrasjon.png', 'practice_logged', 0, 1),
  ('practice_total_300',   'Singing in the shade',   'Øv 300 minutter totalt.',     'standardillustrasjon.png', 'practice_logged', 0, 2),
  ('practice_total_1000',  'Millennium',             'Øv 1000 minutter totalt.',    'standardillustrasjon.png', 'practice_logged', 0, 3),
  ('practice_streak_5',    'Take 5',                 'Øv fem dagar på rad.',        'standardillustrasjon.png', 'practice_logged', 0, 5),
  ('practice_streak_11',   'Take 11',                'Øv elleve dagar på rad.',     'standardillustrasjon.png', 'practice_logged', 0, 6),
  ('practice_streak_30',   'Halvhalvtres',           'Øv 30 dagar på rad.',         'standardillustrasjon.png', 'practice_logged', 0, 7),
  ('practice_streak_42',   'MARaton',                'Øv førtito dagar på rad.',    'standardillustrasjon.png', 'practice_logged', 0, 8),
  ('practice_streak_69',   '69',                     'Øv sekstini dagar på rad.',   'standardillustrasjon.png', 'practice_logged', 0, 9),
  ('songs_known_24',       'Rota til alt godt',      'Lær 24 songar.',              'standardillustrasjon.png', 'song_knowledge_set', 0, 10),
  ('songs_known_56',       'De Drager Lå',           'Lær 56 songar.',              'standardillustrasjon.png', 'song_knowledge_set', 0, 11),
  ('songs_known_80',       'Til Märk hur og forbi',  'Lær 80 songar.',              'standardillustrasjon.png', 'song_knowledge_set', 0, 12),
  ('songs_known_100',      'Centurion',              'Lær 100 songar.',             'standardillustrasjon.png', 'song_knowledge_set', 0, 13),
  ('songs_known_150',      'Klippen',                'Lær 150 songar.',             'standardillustrasjon.png', 'song_knowledge_set', 0, 14),
  ('songs_known_200',      'Veni, midi, vici',       'Lær 200 songar.',             'standardillustrasjon.png', 'song_knowledge_set', 0, 15);
