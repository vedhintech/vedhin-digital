-- Founder login after a reset (password hash, encrypted authenticator key, session version) and one-time reset links (hash only).
CREATE TABLE IF NOT EXISTS admin_auth (id INTEGER PRIMARY KEY CHECK (id = 1), pw_hash TEXT NOT NULL, pw_salt TEXT NOT NULL, totp_enc TEXT NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admin_reset_tokens (hash TEXT PRIMARY KEY, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT);
