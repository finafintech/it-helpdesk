-- IT Helpdesk schema (PostgreSQL). Runs once on a fresh database volume.

CREATE TABLE users (
  id            bigserial PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('requester', 'pjowner', 'admin')),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE projects (
  key        text PRIMARY KEY,
  name       text NOT NULL UNIQUE,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  project     text NOT NULL DEFAULT 'digital' REFERENCES projects(key),
  description text,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project, name)
);

CREATE INDEX categories_project_idx ON categories (project);

CREATE TABLE project_environments (
  id         serial PRIMARY KEY,
  project    text NOT NULL REFERENCES projects(key),
  key        text NOT NULL,
  name       text NOT NULL,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project, key)
);

CREATE INDEX project_environments_project_idx ON project_environments (project);

CREATE TABLE issues (
  id           bigserial PRIMARY KEY,
  subject      text NOT NULL,
  description  text NOT NULL,
  category_id  integer NOT NULL REFERENCES categories(id),
  priority     text NOT NULL DEFAULT 'medium'
               CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  environment  text NOT NULL DEFAULT 'production',
  project      text NOT NULL DEFAULT 'digital' REFERENCES projects(key),
  status       text NOT NULL DEFAULT 'submitted'
               CHECK (status IN ('draft', 'submitted', 'in_review', 'in_progress', 'waiting', 'resolved', 'closed', 'cancelled')),
  requester_id bigint NOT NULL REFERENCES users(id),
  assignee_id  bigint REFERENCES users(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz,
  closed_at    timestamptz,
  jira_issue_key text,
  jira_issue_url text,
  jira_sync_status text NOT NULL DEFAULT 'not_requested'
                   CHECK (jira_sync_status IN ('not_requested', 'pending', 'synced', 'failed')),
  jira_sync_error text,
  jira_synced_at timestamptz
);

CREATE INDEX issues_status_idx ON issues (status);
CREATE INDEX issues_requester_idx ON issues (requester_id);
CREATE INDEX issues_assignee_idx ON issues (assignee_id);
CREATE INDEX issues_category_idx ON issues (category_id);
CREATE INDEX issues_created_idx ON issues (created_at DESC);

CREATE TABLE issue_history (
  id         bigserial PRIMARY KEY,
  issue_id   bigint NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  actor_id   bigint REFERENCES users(id),
  action     text NOT NULL,
  field      text,
  from_value text,
  to_value   text,
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX issue_history_issue_idx ON issue_history (issue_id, created_at);

CREATE TABLE attachments (
  id          bigserial PRIMARY KEY,
  issue_id    bigint NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  filename    text NOT NULL,
  stored_name text NOT NULL UNIQUE,
  mime_type   text NOT NULL,
  size_bytes  integer NOT NULL,
  uploaded_by bigint REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX attachments_issue_idx ON attachments (issue_id);

-- One Jira connection per helpdesk project. Tokens are stored encrypted (AES-256-GCM).
CREATE TABLE project_jira_settings (
  project             text PRIMARY KEY REFERENCES projects(key),
  base_url            text NOT NULL,
  project_key         text NOT NULL,
  issue_type          text NOT NULL DEFAULT 'Task',
  auth_type           text NOT NULL DEFAULT 'basic' CHECK (auth_type IN ('basic', 'bearer')),
  auth_email          text,
  api_token_encrypted text NOT NULL,
  is_enabled          boolean NOT NULL DEFAULT true,
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Public magic links. Hashes are used for lookup and the encrypted token lets
-- the helpdesk re-copy the same link later.
CREATE TABLE share_links (
  id              bigserial PRIMARY KEY,
  issue_id        bigint NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  kind            text NOT NULL DEFAULT 'ticket' CHECK (kind IN ('requester', 'vendor', 'ticket')),
  token_hash      text NOT NULL UNIQUE,
  token_encrypted text,
  vendor_enabled  boolean NOT NULL DEFAULT false,
  expires_at      timestamptz NOT NULL,
  used_at         timestamptz,
  revoked_at      timestamptz,
  created_by      bigint REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX share_links_issue_idx ON share_links (issue_id, kind);

-- Notes written by vendors through their public link.
CREATE TABLE issue_comments (
  id          bigserial PRIMARY KEY,
  issue_id    bigint NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  body        text NOT NULL,
  source      text NOT NULL DEFAULT 'vendor',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX issue_comments_issue_idx ON issue_comments (issue_id, created_at);
