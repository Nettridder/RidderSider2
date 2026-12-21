-- 016_notifications.sql — push notifications (Web Push) and events.
--
-- Run ONCE. Safe to run again: every table is only created when it is missing.
-- Paste in the Domeneshop database browser (SQL) and run.
--
-- What is added:
--   push_subscriptions  one row per browser/phone a member has turned notifications on for.
--   events              arrangements (concert, party ...). With remind_day_before on, the cron job
--                       api/cron/dispatch.php sends "I morgon: ..." the evening before.
--   notifications       messages admins send: now, or at a set time. Also the reminders made from events.
--
-- All times (starts_at, send_at, sent_at) are Norwegian local time (Europe/Oslo), written by PHP.

USE `armeriddereno05`;

SET NAMES utf8mb4;

-- SAFETY: never run this in the old live site's database.
SET @STOP_this_is_the_live_database_choose_the_dev_database = IF(DATABASE() = 'armeriddere', (SELECT 1 UNION SELECT 2), 1);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id            int(11)       NOT NULL AUTO_INCREMENT,
  created_at    timestamp     NOT NULL DEFAULT current_timestamp(),
  updated_at    timestamp     NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  member_id     int(11)       NOT NULL,
  endpoint      varchar(512)  NOT NULL,
  endpoint_hash char(64)      NOT NULL,
  p256dh        varchar(128)  NOT NULL,
  auth          varchar(64)   NOT NULL,
  user_agent    varchar(255)  NULL,
  last_success_at datetime    NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_push_subscriptions_endpoint (endpoint_hash),
  KEY ix_push_subscriptions_member (member_id),
  CONSTRAINT fk_push_subscriptions_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id                int(11)      NOT NULL AUTO_INCREMENT,
  created_at        timestamp    NOT NULL DEFAULT current_timestamp(),
  updated_at        timestamp    NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  created_by        int(11)      NULL,
  updated_by        int(11)      NULL,
  title             varchar(128) NOT NULL,
  starts_at         datetime     NOT NULL,
  location          varchar(128) NULL,
  description       text         NULL,
  remind_day_before bool         NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY ix_events_starts_at (starts_at),
  CONSTRAINT fk_events_created_by FOREIGN KEY (created_by) REFERENCES members (id) ON DELETE SET NULL,
  CONSTRAINT fk_events_updated_by FOREIGN KEY (updated_by) REFERENCES members (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id          int(11)       NOT NULL AUTO_INCREMENT,
  created_at  timestamp     NOT NULL DEFAULT current_timestamp(),
  updated_at  timestamp     NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  created_by  int(11)       NULL,
  updated_by  int(11)       NULL,
  kind        enum('manual','event_reminder') NOT NULL DEFAULT 'manual',
  event_id    int(11)       NULL,
  title       varchar(100)  NOT NULL,
  body        varchar(1000) NOT NULL,
  url         varchar(255)  NULL,
  target      enum('all','T1','T2','B1','B2','DIR') NOT NULL DEFAULT 'all',
  send_at     datetime      NOT NULL,
  status      enum('pending','sending','sent') NOT NULL DEFAULT 'pending',
  sent_at     datetime      NULL,
  sent_count  smallint      NULL,
  PRIMARY KEY (id),
  -- One reminder per event: the cron job can run often without sending twice. NULL event_id (manual) is not limited.
  UNIQUE KEY uq_notifications_event_kind (event_id, kind),
  KEY ix_notifications_due (status, send_at),
  CONSTRAINT fk_notifications_event FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_created_by FOREIGN KEY (created_by) REFERENCES members (id) ON DELETE SET NULL,
  CONSTRAINT fk_notifications_updated_by FOREIGN KEY (updated_by) REFERENCES members (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
