CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, email TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('senior_admin','regional_admin','staff')), status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused')), must_change INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY, name TEXT NOT NULL, region TEXT NOT NULL DEFAULT 'NZ', description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memberships (user_id TEXT NOT NULL REFERENCES users(id), team_id TEXT NOT NULL REFERENCES teams(id), PRIMARY KEY(user_id,team_id));
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), csrf TEXT NOT NULL, team_id TEXT NOT NULL REFERENCES teams(id), created_at TEXT NOT NULL, last_seen INTEGER NOT NULL, expires INTEGER NOT NULL, device TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, identifier TEXT NOT NULL, ip_hash TEXT NOT NULL, at INTEGER NOT NULL, success INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_time ON attempts(at);
CREATE TABLE IF NOT EXISTS records (scope TEXT NOT NULL, name TEXT NOT NULL, value TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(scope,name));
CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES teams(id), user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, value TEXT NOT NULL, base_version INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reviewed_by TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, user_id TEXT, team_id TEXT, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES teams(id), title TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS participants (conversation_id TEXT NOT NULL REFERENCES conversations(id), user_id TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(conversation_id,user_id));
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id), user_id TEXT NOT NULL REFERENCES users(id), text TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, scope TEXT NOT NULL, kind TEXT NOT NULL, owner_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS files_scope ON files(scope);

CREATE TABLE IF NOT EXISTS app_settings (id TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS account_emails (user_id TEXT PRIMARY KEY REFERENCES users(id), email TEXT NOT NULL COLLATE NOCASE UNIQUE, verified_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS email_tokens (token_hash TEXT PRIMARY KEY, purpose TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), email TEXT NOT NULL, password_hash TEXT NOT NULL, expires INTEGER NOT NULL, consumed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);

CREATE INDEX IF NOT EXISTS email_tokens_user ON email_tokens(user_id,purpose,created_at);

CREATE TABLE IF NOT EXISTS mail_requests (id TEXT PRIMARY KEY, identifier TEXT NOT NULL, ip_hash TEXT NOT NULL, at INTEGER NOT NULL);

CREATE INDEX IF NOT EXISTS mail_requests_time ON mail_requests(at);

CREATE TABLE IF NOT EXISTS email_deliveries (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, user_id TEXT NOT NULL, invoice_id TEXT NOT NULL, recipient TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL, provider_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS record_guards (id TEXT PRIMARY KEY, ok INTEGER NOT NULL CHECK(ok=1));

CREATE TABLE IF NOT EXISTS activity_days (user_id TEXT NOT NULL REFERENCES users(id), team_id TEXT NOT NULL REFERENCES teams(id), day TEXT NOT NULL, seconds REAL NOT NULL DEFAULT 0, last_ping INTEGER NOT NULL, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, PRIMARY KEY(user_id,team_id,day));

CREATE TABLE IF NOT EXISTS login_history (id TEXT PRIMARY KEY, session_hash TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), team_id TEXT NOT NULL REFERENCES teams(id), started_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, ended_at INTEGER, expires INTEGER NOT NULL);

CREATE INDEX IF NOT EXISTS login_history_team ON login_history(team_id,started_at);
CREATE TABLE IF NOT EXISTS approval_reviews (approval_id TEXT PRIMARY KEY REFERENCES approvals(id), reviewer_id TEXT NOT NULL REFERENCES users(id), decision TEXT NOT NULL CHECK(decision IN ('approved','denied')), reason TEXT NOT NULL DEFAULT '', reviewed_at TEXT NOT NULL);
