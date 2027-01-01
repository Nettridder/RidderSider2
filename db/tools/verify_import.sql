-- Compares row counts: old table (copied into this database) vs new table. Run AFTER the import.
-- A difference is fine only if you can explain it (for example: members = Medlemmar + app_users merged,
-- rows with no matching song skipped, test users left out). Write the explanation in .info/MIGRATION.md.
-- Edit the list if the import script uses other tables.
SELECT 'Medlemmar -> members'                AS mapping, (SELECT COUNT(*) FROM Medlemmar)           AS old_rows, (SELECT COUNT(*) FROM members)             AS new_rows
UNION ALL SELECT 'Songar -> songs',                      (SELECT COUNT(*) FROM Songar),              (SELECT COUNT(*) FROM songs)
UNION ALL SELECT 'Stemmefiler -> song_voice_files',      (SELECT COUNT(*) FROM Stemmefiler),         (SELECT COUNT(*) FROM song_voice_files)
UNION ALL SELECT 'Sjangrar -> genres',                   (SELECT COUNT(*) FROM Sjangrar),            (SELECT COUNT(*) FROM genres)
UNION ALL SELECT 'SongarSjangrar -> song_genres',        (SELECT COUNT(*) FROM SongarSjangrar),      (SELECT COUNT(*) FROM song_genres)
UNION ALL SELECT 'MedlemmarSongar -> member_songs',      (SELECT COUNT(*) FROM MedlemmarSongar),     (SELECT COUNT(*) FROM member_songs)
UNION ALL SELECT 'Repertoar -> repertoires',             (SELECT COUNT(*) FROM Repertoar),           (SELECT COUNT(*) FROM repertoires)
UNION ALL SELECT 'RepertoarSongar -> repertoire_songs',  (SELECT COUNT(*) FROM RepertoarSongar),     (SELECT COUNT(*) FROM repertoire_songs)
UNION ALL SELECT 'Eigenøving -> practice_logs',          (SELECT COUNT(*) FROM `Eigenøving`),        (SELECT COUNT(*) FROM practice_logs)
UNION ALL SELECT 'Øvingsplan -> practice_plans',         (SELECT COUNT(*) FROM `Øvingsplan`),        (SELECT COUNT(*) FROM practice_plans)
UNION ALL SELECT 'Resolusjonar -> resolutions',          (SELECT COUNT(*) FROM Resolusjonar),        (SELECT COUNT(*) FROM resolutions)
UNION ALL SELECT 'MedlemmarAchievements -> member_achievements', (SELECT COUNT(*) FROM MedlemmarAchievements), (SELECT COUNT(*) FROM member_achievements);

-- Orphans: should all be 0. (Foreign keys stop most of these, but NULLs and skipped rows can still hide problems.)
SELECT 'members without a password' AS check_name, COUNT(*) AS n FROM members WHERE password_hash IS NULL
UNION ALL SELECT 'songs without any voice file', COUNT(*) FROM songs s WHERE NOT EXISTS (SELECT 1 FROM song_voice_files f WHERE f.song_id = s.id)
UNION ALL SELECT 'members with default picture', COUNT(*) FROM members WHERE image_file = 'ukjend_ridder.png'
UNION ALL SELECT 'duplicate emails (case-insensitive)', COUNT(*) FROM (SELECT LOWER(email) FROM members GROUP BY LOWER(email) HAVING COUNT(*) > 1) d;
