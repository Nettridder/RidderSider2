<?php
/* POST {message, anonymous} -> emails Rittmester from the Anonym Forum (rittmester@armeriddere.no).
   Used by the forum page (kontakt/forum.html). Messages to Nettridder go through report-problem.php instead.

   anonymous = true: the mail has no name, no email and no member number, and no Reply-To.
   anonymous = false: the mail says who it is from, with the member's address as Reply-To.
   Signed-in members only, so the forum cannot be used by strangers. Nothing is stored in the database
   except a rate-limit record, which keeps a hash of the email, not the email itself. */

require __DIR__ . '/_lib/core.php';
require __DIR__ . '/_lib/auth.php';
require __DIR__ . '/_lib/mail.php';

const FORUM_TO = 'rittmester@armeriddere.no';

require_method('POST');
$me = require_login();
$body = json_body();

$message = mb_substr(trim((string) ($body['message'] ?? '')), 0, 5000);
$anonymous = !empty($body['anonymous']);
if (mb_strlen($message) < 5) json_error(400, 'Skriv en melding først (minst 5 tegn).');

$limitKey = hash('sha256', $me['email']);
if (too_many_attempts('contact', $limitKey, 5, 10, 60)) json_error(429, 'Du har sendt mange meldinger. Prøv igjen senere.');
record_attempt('contact', $limitKey);

if ($anonymous) {
  $sent = send_mail(
    FORUM_TO,
    'Anonym Forum: melding',
    "Anonym melding fra Anonym Forum.\n\n$message",
    null,
    false
  );
} else {
  $name = trim($me['first_name'] . ' ' . $me['last_name']);
  $sent = send_mail(
    FORUM_TO,
    "Forum: melding fra $name",
    "Melding fra Anonym Forum.\n\nFra: $name <{$me['email']}> (medlem nr. {$me['id']})\n\n$message",
    $me['email'],
    false
  );
}
if (!$sent) json_error(500, 'Meldingen kunne ikke sendes. Prøv igjen senere.');

json_out(['ok' => true]);
