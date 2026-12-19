-- Buyer assistant: which shop a buyer's WhatsApp number is talking to.
CREATE TABLE IF NOT EXISTS buyer_chats (
  phone TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  lang TEXT,
  opted_out_at TEXT,
  created_at TEXT,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_buyer_chats_shop ON buyer_chats(shop_id);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_phone ON orders(shop_id, buyer_phone);
