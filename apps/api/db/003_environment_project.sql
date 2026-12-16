-- Adds issue classification fields to databases created before this change.
-- Fresh databases already get these columns from 001_schema.sql, so this is a no-op there.

ALTER TABLE issues ADD COLUMN IF NOT EXISTS environment text NOT NULL DEFAULT 'production';
ALTER TABLE issues ADD COLUMN IF NOT EXISTS project text NOT NULL DEFAULT 'digital';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issues_environment_check') THEN
    ALTER TABLE issues ADD CONSTRAINT issues_environment_check
      CHECK (environment IN ('production', 'uat'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issues_project_check') THEN
    ALTER TABLE issues ADD CONSTRAINT issues_project_check
      CHECK (project IN ('digital', 'cbs', 'bpc'));
  END IF;
END $$;
