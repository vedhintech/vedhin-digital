-- Monthly support (Rs 99): the date until which it is paid, so the dashboard can show renewals due.
ALTER TABLE shops ADD COLUMN support_until TEXT;
CREATE INDEX IF NOT EXISTS idx_preview_events_shop ON preview_events(shop_id, type, at);
CREATE INDEX IF NOT EXISTS idx_chat_shop ON chat_messages(shop_id, at);
