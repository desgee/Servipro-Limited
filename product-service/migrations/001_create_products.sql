-- Servipro Ltd. — Products table

CREATE TABLE IF NOT EXISTS products (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(150)      NOT NULL,
  description TEXT,
  category    VARCHAR(100)      NOT NULL,
  price       NUMERIC(10, 2)    NOT NULL CHECK (price >= 0),
  stock       INTEGER           NOT NULL DEFAULT 0 CHECK (stock >= 0),
  sku         VARCHAR(100) UNIQUE NOT NULL,
  created_at  TIMESTAMP         NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMP         NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_sku      ON products(sku);

-- Seed with Servipro Ltd. initial catalogue
INSERT INTO products (name, description, category, price, stock, sku) VALUES
  ('Wireless Keyboard',   'Compact wireless keyboard with long battery life', 'Electronics', 49.99, 120, 'SKU-ELEC-001'),
  ('USB-C Hub',           '7-in-1 USB-C hub with HDMI and ethernet',          'Electronics', 34.99,  85, 'SKU-ELEC-002'),
  ('Ergonomic Mouse',     'Vertical ergonomic mouse, reduces wrist strain',   'Electronics', 59.99,  60, 'SKU-ELEC-003'),
  ('Desk Lamp',           'LED desk lamp with adjustable brightness',         'Office',      24.99, 200, 'SKU-OFFC-001'),
  ('Notebook A5',         'Premium A5 hardback notebook, 200 pages',          'Stationery',   4.99, 500, 'SKU-STAT-001'),
  ('Standing Desk Mat',   'Anti-fatigue standing desk mat, 90x60cm',         'Office',      39.99,  75, 'SKU-OFFC-002')
ON CONFLICT (sku) DO NOTHING;