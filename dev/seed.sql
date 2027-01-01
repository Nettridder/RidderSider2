-- Local dev only. Runs after the migrations (see dev/initdb/00-migrate.sh).
-- 002_start_data.sql made one member, the owner/admin, without a password. Give them a known one,
-- so every developer can log in right away: dev@example.com / ridder123
UPDATE members
SET email = 'dev@example.com',
    first_name = 'Dev',
    last_name = 'Ridder',
    password_hash = '$2y$12$L.mMs5pmRubDmyKtvTDsR.N2uSo2Cn8ZJP7VCIP9RX4dQRrjsrsm6'
WHERE is_owner = 1;
