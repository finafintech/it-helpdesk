-- Per-project environments. Existing Production/UAT values are seeded for each project.
CREATE TABLE IF NOT EXISTS project_environments (
  id         serial PRIMARY KEY,
  project    text NOT NULL CHECK (project IN ('digital', 'cbs', 'bpc')),
  key        text NOT NULL,
  name       text NOT NULL,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project, key)
);

CREATE INDEX IF NOT EXISTS project_environments_project_idx ON project_environments (project);

INSERT INTO project_environments (project, key, name) VALUES
  ('digital', 'production', 'Production'),
  ('digital', 'uat', 'UAT'),
  ('cbs', 'production', 'Production'),
  ('cbs', 'uat', 'UAT'),
  ('bpc', 'production', 'Production'),
  ('bpc', 'uat', 'UAT')
ON CONFLICT (project, key) DO NOTHING;

ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_environment_check;
