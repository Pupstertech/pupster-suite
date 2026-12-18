CREATE TABLE IF NOT EXISTS app_settings (id TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS account_emails (user_id TEXT PRIMARY KEY REFERENCES users(id), email TEXT NOT NULL COLLATE NOCASE UNIQUE, verified_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS email_tokens (token_hash TEXT PRIMARY KEY, purpose TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), email TEXT NOT NULL, password_hash TEXT NOT NULL, expires INTEGER NOT NULL, consumed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS email_tokens_user ON email_tokens(user_id,purpose,created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS mail_requests (id TEXT PRIMARY KEY, identifier TEXT NOT NULL, ip_hash TEXT NOT NULL, at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS mail_requests_time ON mail_requests(at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS email_deliveries (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, user_id TEXT NOT NULL, invoice_id TEXT NOT NULL, recipient TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL, provider_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS record_guards (id TEXT PRIMARY KEY, ok INTEGER NOT NULL CHECK(ok=1));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS activity_days (user_id TEXT NOT NULL REFERENCES users(id), team_id TEXT NOT NULL REFERENCES teams(id), day TEXT NOT NULL, seconds REAL NOT NULL DEFAULT 0, last_ping INTEGER NOT NULL, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, PRIMARY KEY(user_id,team_id,day));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS login_history (id TEXT PRIMARY KEY, session_hash TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), team_id TEXT NOT NULL REFERENCES teams(id), started_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, ended_at INTEGER, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS login_history_team ON login_history(team_id,started_at);
