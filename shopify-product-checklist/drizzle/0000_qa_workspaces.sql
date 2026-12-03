CREATE TABLE qa_workspaces (
  key TEXT PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE qa_products (
  workspace_key TEXT NOT NULL REFERENCES qa_workspaces(key),
  id TEXT NOT NULL,
  product TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_key, id)
);
--> statement-breakpoint
CREATE INDEX qa_products_workspace_order ON qa_products (workspace_key, added_at DESC, id);
