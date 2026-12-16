-- Adds per-project Jira configuration and Jira fields on issues.
-- Fresh databases already get these from 001_schema.sql, so this is a no-op there.

ALTER TABLE issues ADD COLUMN IF NOT EXISTS jira_issue_key text;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS jira_issue_url text;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS jira_sync_status text NOT NULL DEFAULT 'not_requested';
ALTER TABLE issues ADD COLUMN IF NOT EXISTS jira_sync_error text;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS jira_synced_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issues_jira_sync_status_check') THEN
    ALTER TABLE issues ADD CONSTRAINT issues_jira_sync_status_check
      CHECK (jira_sync_status IN ('not_requested', 'pending', 'synced', 'failed'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS project_jira_settings (
  project             text PRIMARY KEY CHECK (project IN ('digital', 'cbs', 'bpc')),
  base_url            text NOT NULL,
  project_key         text NOT NULL,
  issue_type          text NOT NULL DEFAULT 'Task',
  auth_type           text NOT NULL DEFAULT 'basic' CHECK (auth_type IN ('basic', 'bearer')),
  auth_email          text,
  api_token_encrypted text NOT NULL,
  is_enabled          boolean NOT NULL DEFAULT true,
  updated_at          timestamptz NOT NULL DEFAULT now()
);
