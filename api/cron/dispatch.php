<?php
/* Cron job: sends scheduled notifications that are due, and makes the "I morgon: ..." event reminders.
   Run it every 5-15 minutes from the Domeneshop control panel (Cron). Two ways:
     - PHP command:  php ~/dev/api/cron/dispatch.php
     - URL:          https://dev.armeriddere.no/api/cron/dispatch.php?token=<push.cron_token from private/config.php>
   From the web it only runs with the right token. Prints {"sent": n}. */

require __DIR__ . '/../_lib/core.php';
require __DIR__ . '/../_lib/notify.php';

if (PHP_SAPI !== 'cli') {
  $token = (string) ($_GET['token'] ?? '');
  $expected = (string) (config('push')['cron_token'] ?? '');
  if ($expected === '' || !hash_equals($expected, $token)) json_error(403, 'Ikke tillatt.');
}

set_time_limit(280);
json_out(['sent' => dispatch_due_notifications()]);
