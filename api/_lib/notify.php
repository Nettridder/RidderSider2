<?php
/* Sending notifications to members: now, scheduled, and the automatic event reminders.

   Used by api/send-notification.php (admin), api/push-subscribe.php (test message) and api/cron/dispatch.php.
   All times in the notifications and events tables are Norwegian local time, made here in PHP,
   so they do not depend on the database server's time zone. */

declare(strict_types=1);

require_once __DIR__ . '/webpush.php';

const NOTIFY_TARGETS = ['all', 'T1', 'T2', 'B1', 'B2', 'DIR'];
const REMINDER_HOUR = 18;   // event reminders go out at 18:00 the evening before

function oslo_now(): DateTimeImmutable
{
  return new DateTimeImmutable('now', new DateTimeZone('Europe/Oslo'));
}

function oslo_sql(DateTimeImmutable $time): string
{
  return $time->format('Y-m-d H:i:s');
}

/* Sends to ONE subscription row. Deletes it when the push service says it is gone. Returns true when delivered. */
function push_to_subscription(array $subscription, array $message): bool
{
  $result = attempt(fn() => webpush_send($subscription, $message), ['status' => 0, 'gone' => false]);
  if ($result['gone']) {
    query('DELETE FROM push_subscriptions WHERE id = ?', [$subscription['id']]);
    return false;
  }
  $delivered = $result['status'] >= 200 && $result['status'] < 300;
  if ($delivered) query('UPDATE push_subscriptions SET last_success_at = ? WHERE id = ?', [oslo_sql(oslo_now()), $subscription['id']]);
  return $delivered;
}

/* Subscriptions of the members a target means: 'all' = every active member, otherwise that voice group. */
function subscriptions_for_target(string $target): array
{
  $sql = 'SELECT s.* FROM push_subscriptions s JOIN members m ON m.id = s.member_id WHERE m.status = \'active\'';
  $params = [];
  if ($target !== 'all') {
    $sql .= ' AND m.voice_group = ?';
    $params[] = $target;
  }
  return query($sql, $params)->fetchAll();
}

function notification_message(array $row): array
{
  return ['title' => $row['title'], 'body' => $row['body'], 'url' => $row['url'] ?: 'index.html'];
}

/* Sends one notifications row to its target and marks it sent. Safe to call twice: only the first call gets to send. */
function send_notification_row(array $row): int
{
  $claimed = query('UPDATE notifications SET status = \'sending\' WHERE id = ? AND status = \'pending\'', [$row['id']])->rowCount();
  if (!$claimed) return 0;

  $delivered = 0;
  foreach (subscriptions_for_target($row['target']) as $subscription) {
    if (push_to_subscription($subscription, notification_message($row))) $delivered++;
  }
  query('UPDATE notifications SET status = \'sent\', sent_at = ?, sent_count = ? WHERE id = ?', [oslo_sql(oslo_now()), $delivered, $row['id']]);
  return $delivered;
}

/* Makes a reminder row for every event that starts soon and has none yet. The unique key (event_id, kind)
   means running this every few minutes never makes two. Reminder time: 18:00 the day before the event. */
function queue_event_reminders(): void
{
  $now = oslo_now();
  $events = query(
    'SELECT * FROM events WHERE remind_day_before = 1 AND starts_at > ? AND starts_at < ?',
    [oslo_sql($now), oslo_sql($now->modify('+2 days'))]
  )->fetchAll();

  foreach ($events as $event) {
    $starts = new DateTimeImmutable($event['starts_at'], new DateTimeZone('Europe/Oslo'));
    $remindAt = $starts->modify('-1 day')->setTime(REMINDER_HOUR, 0);
    if ($now < $remindAt) continue;   // not yet time

    $isToday = $starts->format('Y-m-d') === $now->format('Y-m-d');
    $body = $starts->format('H:i') . ($event['location'] ? ', ' . $event['location'] : '');
    query(
      'INSERT IGNORE INTO notifications (kind, event_id, title, body, url, target, send_at) VALUES (\'event_reminder\', ?, ?, ?, ?, \'all\', ?)',
      [$event['id'], ($isToday ? 'I dag: ' : 'I morgon: ') . $event['title'], $body, 'ridderdata/kalender.html', oslo_sql($now)]
    );
  }
}

/* Sends every pending notification whose time has come. Returns how many rows were sent. */
function dispatch_due_notifications(): int
{
  attempt('queue_event_reminders');
  $due = query('SELECT * FROM notifications WHERE status = \'pending\' AND send_at <= ? ORDER BY send_at', [oslo_sql(oslo_now())])->fetchAll();
  foreach ($due as $row) attempt(fn() => send_notification_row($row));
  return count($due);
}
