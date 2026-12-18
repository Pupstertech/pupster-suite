CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, email TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('senior_admin','regional_admin','staff')), status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused')), must_change INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY, name TEXT NOT NULL, region TEXT NOT NULL DEFAULT 'NZ', description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS memberships (user_id TEXT NOT NULL REFERENCES users(id), team_id TEXT NOT NULL REFERENCES teams(id), PRIMARY KEY(user_id,team_id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), csrf TEXT NOT NULL, team_id TEXT NOT NULL REFERENCES teams(id), created_at TEXT NOT NULL, last_seen INTEGER NOT NULL, expires INTEGER NOT NULL, device TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, identifier TEXT NOT NULL, ip_hash TEXT NOT NULL, at INTEGER NOT NULL, success INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS attempts_time ON attempts(at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS records (scope TEXT NOT NULL, name TEXT NOT NULL, value TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(scope,name));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES teams(id), user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, value TEXT NOT NULL, base_version INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reviewed_by TEXT, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, user_id TEXT, team_id TEXT, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES teams(id), title TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS participants (conversation_id TEXT NOT NULL REFERENCES conversations(id), user_id TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(conversation_id,user_id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id), user_id TEXT NOT NULL REFERENCES users(id), text TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
