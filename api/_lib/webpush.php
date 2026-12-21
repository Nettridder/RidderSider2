<?php
/* Web Push from PHP, with no library (the site has no Composer). Needs the openssl and curl extensions.

   How a push works:
     1. A member's browser subscribes and gives us {endpoint, p256dh, auth} (table push_subscriptions).
        The endpoint is a URL at Apple / Google / Mozilla's push service.
     2. We POST an encrypted message to that URL (RFC 8291, aes128gcm), signed with our VAPID key (RFC 8292),
        so the push service knows it comes from this site.
     3. The push service wakes the browser, and app/sw.js shows the notification.

   Config (~/private/config.php), key 'push':
     'public_key'      => VAPID public key, base64url (this is what the browser gets)
     'private_key_pem' => VAPID private key, PEM text
     'subject'         => 'mailto:nettridder@armeriddere.no'
     'cron_token'      => long random string for api/cron/dispatch.php
   Make the keys with:  php db/tools/gen_vapid.php */

declare(strict_types=1);

function b64url_encode(string $data): string
{
  return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function b64url_decode(string $text): string
{
  $decoded = base64_decode(strtr($text, '-_', '+/') . str_repeat('=', (4 - strlen($text) % 4) % 4), true);
  return $decoded === false ? '' : $decoded;
}

/* The push services we accept as a subscription address. Stops a member from making the server call any other URL. */
const PUSH_SERVICE_HOST_SUFFIXES = ['googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];

function is_push_service_endpoint(string $endpoint): bool
{
  $parts = parse_url($endpoint);
  if (!$parts || ($parts['scheme'] ?? '') !== 'https' || empty($parts['host']) || isset($parts['user']) || isset($parts['port'])) return false;
  $host = strtolower($parts['host']);
  foreach (PUSH_SERVICE_HOST_SUFFIXES as $suffix) {
    if ($host === $suffix || str_ends_with($host, '.' . $suffix)) return true;
  }
  return false;
}

/* ---------- keys ---------- */

/* A 65-byte uncompressed P-256 point (0x04 + x + y) as a PEM public key, which is what openssl wants. */
function ec_public_pem(string $point): string
{
  $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $point;
  return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

/* The 65-byte uncompressed public point of an openssl EC key. */
function ec_public_point($key): string
{
  $ec = openssl_pkey_get_details($key)['ec'];
  return "\x04" . str_pad($ec['x'], 32, "\0", STR_PAD_LEFT) . str_pad($ec['y'], 32, "\0", STR_PAD_LEFT);
}

function new_ec_key()
{
  $key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
  if (!$key) throw new RuntimeException('openssl cannot make an EC key: ' . openssl_error_string());
  return $key;
}

/* ---------- VAPID (RFC 8292) ---------- */

/* openssl signs with DER (ASN.1); a JWT wants the raw 64 bytes r + s. */
function der_signature_to_raw(string $der): string
{
  $offset = 2;
  if (ord($der[1]) & 0x80) $offset += ord($der[1]) & 0x7f;   // long form length
  $parts = [];
  for ($i = 0; $i < 2; $i++) {
    $length = ord($der[$offset + 1]);
    $integer = substr($der, $offset + 2, $length);
    $parts[] = str_pad(ltrim($integer, "\0"), 32, "\0", STR_PAD_LEFT);
    $offset += 2 + $length;
  }
  return $parts[0] . $parts[1];
}

function vapid_authorization(string $endpoint): string
{
  $push = config('push');
  $origin = parse_url($endpoint, PHP_URL_SCHEME) . '://' . parse_url($endpoint, PHP_URL_HOST);
  $signingInput = b64url_encode(json_encode(['typ' => 'JWT', 'alg' => 'ES256']))
    . '.' . b64url_encode(json_encode(['aud' => $origin, 'exp' => time() + 12 * 3600, 'sub' => $push['subject']]));
  $privateKey = openssl_pkey_get_private($push['private_key_pem']);
  if (!$privateKey || !openssl_sign($signingInput, $der, $privateKey, OPENSSL_ALGO_SHA256)) {
    throw new RuntimeException('VAPID signing failed: ' . openssl_error_string());
  }
  return 'vapid t=' . $signingInput . '.' . b64url_encode(der_signature_to_raw($der)) . ', k=' . $push['public_key'];
}

/* ---------- payload encryption (RFC 8291, aes128gcm, one record) ---------- */

function hkdf_sha256(string $salt, string $inputKey, string $info, int $length): string
{
  $pseudoRandomKey = hash_hmac('sha256', $inputKey, $salt, true);
  return substr(hash_hmac('sha256', $info . "\x01", $pseudoRandomKey, true), 0, $length);   // length <= 32: one block
}

/* The request body for one subscription: header (salt, record size, our key) + encrypted message. */
function webpush_encrypt(string $payload, string $browserPublicPoint, string $authSecret): string
{
  $ephemeral = new_ec_key();
  $ourPoint = ec_public_point($ephemeral);

  $peer = openssl_pkey_get_public(ec_public_pem($browserPublicPoint));
  $shared = $peer ? openssl_pkey_derive($peer, $ephemeral) : false;
  if ($shared === false) throw new RuntimeException('ECDH failed: ' . openssl_error_string());

  $salt = random_bytes(16);
  $inputKey = hkdf_sha256($authSecret, $shared, "WebPush: info\0" . $browserPublicPoint . $ourPoint, 32);
  $contentKey = hkdf_sha256($salt, $inputKey, "Content-Encoding: aes128gcm\0", 16);
  $nonce = hkdf_sha256($salt, $inputKey, "Content-Encoding: nonce\0", 12);

  $encrypted = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $contentKey, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
  if ($encrypted === false) throw new RuntimeException('Encryption failed: ' . openssl_error_string());

  return $salt . pack('N', 4096) . chr(strlen($ourPoint)) . $ourPoint . $encrypted . $tag;
}

/* ---------- sending ---------- */

/* Sends one message. $subscription: a push_subscriptions row. $message: ['title' => , 'body' => , 'url' => ].
   Returns ['status' => HTTP status (0 = no answer), 'gone' => true when the subscription is dead and should be deleted]. */
function webpush_send(array $subscription, array $message): array
{
  if (!is_push_service_endpoint($subscription['endpoint'])) return ['status' => 0, 'gone' => true];

  $payload = json_encode($message, JSON_UNESCAPED_UNICODE);
  $body = webpush_encrypt($payload, b64url_decode($subscription['p256dh']), b64url_decode($subscription['auth']));

  $curl = curl_init($subscription['endpoint']);
  curl_setopt_array($curl, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $body,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 10,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
    CURLOPT_HTTPHEADER => [
      'Authorization: ' . vapid_authorization($subscription['endpoint']),
      'Content-Encoding: aes128gcm',
      'Content-Type: application/octet-stream',
      'TTL: 86400',
      'Urgency: normal',
    ],
  ]);
  $response = curl_exec($curl);
  $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
  $error = curl_error($curl);

  if ($status < 200 || $status >= 300) error_log("[push] status $status for {$subscription['id']}: " . ($error ?: (string) $response));
  return ['status' => $status, 'gone' => in_array($status, [404, 410], true)];
}
