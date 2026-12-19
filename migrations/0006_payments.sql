-- Money received from clients (Vedhin's own sales). Filled by "Mark as paid" now; a payment gateway can write here later (method = 'gateway').
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  shop_id TEXT,
  at TEXT NOT NULL,
  amount INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'setup',
  method TEXT NOT NULL DEFAULT 'upi',
  ref TEXT
);
CREATE INDEX IF NOT EXISTS idx_payments_at ON payments(at);
