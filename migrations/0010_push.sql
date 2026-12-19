-- Founder phone app: Web Push subscriptions of the founder's devices (admin panel added to the home screen).
CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL, ua TEXT, last_ok_at TEXT);
