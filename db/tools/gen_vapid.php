<?php
/* Makes the VAPID key pair and cron token for push notifications. Run ONCE, on your own computer:

     php db/tools/gen_vapid.php

   Copy the printed 'push' block into ~/private/config.php on the server (see .info/config.example.php).
   Never commit the private key. Making new keys later turns notifications off for everyone
   (members must turn them on again), so keep the first set. */

$key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
if (!$key) { fwrite(STDERR, "openssl cannot make an EC key\n"); exit(1); }

$ec = openssl_pkey_get_details($key)['ec'];
$point = "\x04" . str_pad($ec['x'], 32, "\0", STR_PAD_LEFT) . str_pad($ec['y'], 32, "\0", STR_PAD_LEFT);
$public = rtrim(strtr(base64_encode($point), '+/', '-_'), '=');
openssl_pkey_export($key, $pem);

echo "  'push' => [\n";
echo "    'public_key' => '$public',\n";
echo "    'private_key_pem' => <<<'PEM'\n" . trim($pem) . "\nPEM,\n";
echo "    'subject' => 'mailto:nettridder@armeriddere.no',\n";
echo "    'cron_token' => '" . bin2hex(random_bytes(24)) . "',\n";
echo "  ],\n";
