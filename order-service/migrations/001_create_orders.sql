-- Servipro Ltd. — Orders table

CREATE TABLE IF NOT EXISTS orders (
  id              SERIAL PRIMARY KEY,
  customer_id     VARCHAR(100)    NOT NULL,
  customer_name   VARCHAR(150)    NOT NULL,
  customer_email  VARCHAR(150)    NOT NULL,
  status          VARCHAR(50)     NOT NULL DEFAULT 'pending',
  total           NUMERIC(10, 2)  NOT NULL DEFAULT 0,
  created_at      TIMESTAMP       NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMP       NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id          SERIAL PRIMARY KEY,
  order_id    INTEGER         NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id  INTEGER         NOT NULL,
  product_name VARCHAR(150)   NOT NULL,
  quantity    INTEGER         NOT NULL CHECK (quantity > 0),
  unit_price  NUMERIC(10, 2)  NOT NULL,
  subtotal    NUMERIC(10, 2)  NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_customer  ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status    ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);