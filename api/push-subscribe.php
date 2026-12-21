<?php
/* Notifications for the logged-in member's own devices.

   GET  -> {public_key}                              the VAPID key the browser needs to subscribe
   POST {action: 'subscribe', subscription: {endpoint, keys: {p256dh, auth}}}   turn on for this device
   POST {action: 'unsubscribe', endpoint}                                         turn off for this device
   POST {action: 'status', endpoint}                  -> {subscribed: bool}       is this device on?
   POST {action: 'test'}                              -> {sent: n}                sends a test message to the member's devices */

require __DIR__ . '/_lib/core.php';
require __DIR__ . '/_lib/auth.php';
require __DIR__ . '/_lib/notify.php';

$me = require_login();

if ($_SERVER['REQUEST_METHOD'] === 'GET') json_out(['public_key' => config('push')['public_key']]);
require_method('POST');

$body = json_body();
$action = $body['action'] ?? '';

if ($action === 'subscribe') {
  $subscription = $body['subscription'] ?? [];
  $endpoint = (string) ($subscription['endpoint'] ?? '');
  $p256dh = (string) ($subscription['keys']['p256dh'] ?? '');
  $auth = (string) ($subscription['keys']['auth'] ?? '');

  if (strlen($endpoint) > 512 || !is_push_service_endpoint($endpoint)) json_error(400, 'Denne enheten støtter ikke varsler.');
  if (strlen(b64url_decode($p256dh)) !== 65 || strlen(b64url_decode($auth)) !== 16) json_error(400, 'Ugyldig abonnement.');

  // The same device can be used by another member later: the row then moves to whoever subscribes now.
  query(
    'INSERT INTO push_subscriptions (member_id, endpoint, endpoint_hash, p256dh, auth, user_agent) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE member_id = VALUES(member_id), p256dh = VALUES(p256dh), auth = VALUES(auth), user_agent = VALUES(user_agent)',
    [$me['id'], $endpoint, hash('sha256', $endpoint), $p256dh, $auth, substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255)]
  );
  json_out(['subscribed' => true]);
}

if ($action === 'unsubscribe' || $action === 'status') {
  $hash = hash('sha256', (string) ($body['endpoint'] ?? ''));
  if ($action === 'unsubscribe') {
    query('DELETE FROM push_subscriptions WHERE endpoint_hash = ? AND member_id = ?', [$hash, $me['id']]);
    json_out(['subscribed' => false]);
  }
  $found = query('SELECT 1 FROM push_subscriptions WHERE endpoint_hash = ? AND member_id = ?', [$hash, $me['id']])->fetchColumn();
  json_out(['subscribed' => (bool) $found]);
}

if ($action === 'test') {
  $subscriptions = query('SELECT * FROM push_subscriptions WHERE member_id = ?', [$me['id']])->fetchAll();
  if (!$subscriptions) json_error(409, 'Du har ikke slått på varsler på noen enhet ennå.');
  $sent = 0;
  foreach ($subscriptions as $subscription) {
    if (push_to_subscription($subscription, ['title' => 'Testvarsel', 'body' => 'Varsler fungerer. Dette er en test fra Arme Riddere.', 'url' => 'profil/innstillinger.html'])) $sent++;
  }
  json_out(['sent' => $sent]);
}

json_error(400, 'Ukjent handling.');
