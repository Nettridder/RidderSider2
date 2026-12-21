<?php
/* POST (Admin) -> makes a notification, and sends it at once when it is not scheduled for later.

   Request: {title, body, url?, target: 'all'|'T1'|'T2'|'B1'|'B2'|'DIR', send_at?: 'YYYY-MM-DDTHH:MM' (Norwegian time)}
   Response: {row: {...notifications row...}}
   A scheduled one that is not yet sent can be cancelled with save.php (delete). The cron job
   api/cron/dispatch.php sends scheduled ones when their time comes. */

require __DIR__ . '/_lib/core.php';
require __DIR__ . '/_lib/auth.php';
require __DIR__ . '/_lib/notify.php';

require_method('POST');
$me = require_login();
require_role($me, 'admin');
$body = json_body();

$title = trim((string) ($body['title'] ?? ''));
$text = trim((string) ($body['body'] ?? ''));
$url = trim((string) ($body['url'] ?? ''));
$target = (string) ($body['target'] ?? 'all');
$sendAtText = trim((string) ($body['send_at'] ?? ''));

if ($title === '' || mb_strlen($title) > 100) json_error(400, 'Tittelen må være mellom 1 og 100 tegn.');
if ($text === '' || mb_strlen($text) > 1000) json_error(400, 'Meldingen må være mellom 1 og 1000 tegn.');
if (!in_array($target, NOTIFY_TARGETS, true)) json_error(400, 'Ukjent mottaker.');
// A link inside the app (e.g. noter/sanger.html) or a full https address. Nothing else, so no javascript: links.
if ($url !== '' && (strlen($url) > 255 || !preg_match('~^(https://[^\s]+|[A-Za-z0-9_./?=&#%-]+)$~', $url))) json_error(400, 'Ugyldig lenke.');

$now = oslo_now();
$sendAt = $now;
if ($sendAtText !== '') {
  $parsed = DateTimeImmutable::createFromFormat('Y-m-d\TH:i', $sendAtText, new DateTimeZone('Europe/Oslo'));
  if (!$parsed) json_error(400, 'Ugyldig tidspunkt.');
  if ($parsed > $now) $sendAt = $parsed;   // a time in the past just means "now"
}

query(
  'INSERT INTO notifications (kind, title, body, url, target, send_at, created_by, updated_by) VALUES (\'manual\', ?, ?, ?, ?, ?, ?, ?)',
  [$title, $text, $url ?: null, $target, oslo_sql($sendAt), $me['id'], $me['id']]
);
$id = (int) db()->lastInsertId();

if ($sendAt <= $now) {
  $row = query('SELECT * FROM notifications WHERE id = ?', [$id])->fetch();
  attempt(fn() => send_notification_row($row));
}

json_out(['row' => row_for_client(query('SELECT * FROM notifications WHERE id = ?', [$id])->fetch())]);
