-- Seller assistant (guided chat in the seller portal): one conversation state per shop.
CREATE TABLE IF NOT EXISTS seller_chat (shop_id TEXT PRIMARY KEY, state_json TEXT NOT NULL, updated_at TEXT);
