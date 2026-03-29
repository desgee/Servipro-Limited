-- Servipro Ltd. — Notifications table
-- Stores a log of every notification sent

CREATE TABLE IF NOT EXISTS notifications (
  id            SERIAL PRIMARY KEY,
  order_id      INTEGER         NOT NULL,
  customer_name VARCHAR(150)    NOT NULL,
  customer_email VARCHAR(150)   NOT NULL,
  event_type    VARCHAR(100)    NOT NULL,
  message       TEXT            NOT NULL,
  status        VARCHAR(50)     NOT NULL DEFAULT 'sent',
  created_at    TIMESTAMP       NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_order    ON notifications(order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_email    ON notifications(customer_email);
CREATE INDEX IF NOT EXISTS idx_notifications_event    ON notifications(event_type);