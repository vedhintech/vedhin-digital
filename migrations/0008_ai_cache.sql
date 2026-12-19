-- Shop chat: answers from the AI fallback are reused for the same question in the same shop and language.
CREATE TABLE IF NOT EXISTS ai_cache (shop_id TEXT NOT NULL, key TEXT NOT NULL, lang TEXT NOT NULL, answer TEXT NOT NULL, at TEXT NOT NULL, hits INTEGER DEFAULT 0, PRIMARY KEY (shop_id, key, lang));
