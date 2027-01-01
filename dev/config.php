<?php
/* Config for LOCAL development only (docker compose). Safe to keep in git: it holds no real secrets.
   The real server config is ~/private/config.php, see .info/config.example.php. */

return [
  'db' => [
    'host' => 'db',
    'name' => 'ridder_dev',
    'user' => 'ridder',
    'password' => 'ridder',
  ],

  'storage_dir' => '/var/storage',

  // Links in (logged) emails. In a Codespace the site is at https://<name>-8080.<domain>, not localhost.
  'site_url' => getenv('CODESPACE_NAME')
    ? 'https://' . getenv('CODESPACE_NAME') . '-8080.' . (getenv('GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN') ?: 'app.github.dev')
    : 'http://localhost:8080',

  // http://localhost has no HTTPS, so the login cookie must be allowed over plain http.
  'cookie_secure' => false,

  'mail' => [
    'from' => 'nettridder@armeriddere.no',
    'from_name' => 'Mannskoret Arme Riddere',
    'contact_to' => 'dev@example.com',
    // No mail is sent. It is written to the log: docker compose logs web
    'log_only' => true,
  ],

  // Push notifications are off locally (they need HTTPS and real keys). Make keys with php db/tools/gen_vapid.php.
  'push' => [
    'public_key' => 'LOCAL_DEV_NOT_SET',
    'private_key_pem' => 'LOCAL_DEV_NOT_SET',
    'subject' => 'mailto:dev@example.com',
    'cron_token' => 'local-dev-token',
  ],
];
