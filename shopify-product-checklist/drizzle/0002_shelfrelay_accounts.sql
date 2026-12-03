CREATE TABLE shelfrelay_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'product-manager')),
  auth_id TEXT UNIQUE NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);
CREATE TABLE shelfrelay_invites (
  email TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'product-manager')),
  token_hash TEXT UNIQUE NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE shelfrelay_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES shelfrelay_accounts(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX shelfrelay_sessions_account ON shelfrelay_sessions(account_id);
CREATE INDEX shelfrelay_sessions_expiry ON shelfrelay_sessions(expires_at);
CREATE TABLE shelfrelay_attempts (
  key TEXT PRIMARY KEY NOT NULL,
  attempts INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX shelfrelay_attempts_expiry ON shelfrelay_attempts(expires_at);
INSERT INTO qa_workspaces (key) VALUES ('shelfrelay-team-v1');
