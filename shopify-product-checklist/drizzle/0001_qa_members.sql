CREATE TABLE qa_members (
  workspace_key TEXT NOT NULL REFERENCES qa_workspaces(key),
  member TEXT NOT NULL,
  user_id TEXT,
  invite_hash TEXT,
  invite_until INTEGER,
  PRIMARY KEY (workspace_key, member),
  UNIQUE (workspace_key, user_id),
  UNIQUE (workspace_key, invite_hash)
);
