-- Adds draft issues, public magic links and vendor comments.

ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_status_check;
ALTER TABLE issues ADD CONSTRAINT issues_status_check
  CHECK (status IN ('draft', 'submitted', 'in_review', 'in_progress', 'waiting', 'resolved', 'closed', 'cancelled'));

CREATE TABLE IF NOT EXISTS share_links (
  id         bigserial PRIMARY KEY,
  issue_id   bigint NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('requester', 'vendor')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  revoked_at timestamptz,
  created_by bigint REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS share_links_issue_idx ON share_links (issue_id, kind);

CREATE TABLE IF NOT EXISTS issue_comments (
  id          bigserial PRIMARY KEY,
  issue_id    bigint NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  body        text NOT NULL,
  source      text NOT NULL DEFAULT 'vendor',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS issue_comments_issue_idx ON issue_comments (issue_id, created_at);
