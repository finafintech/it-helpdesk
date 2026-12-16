-- Dynamic projects. Existing fixed project keys are kept and become editable.
CREATE TABLE IF NOT EXISTS projects (
  key        text PRIMARY KEY,
  name       text NOT NULL UNIQUE,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO projects (key, name) VALUES
  ('digital', 'Digital'),
  ('cbs', 'CBS'),
  ('bpc', 'BPC')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_project_check;
ALTER TABLE project_environments DROP CONSTRAINT IF EXISTS project_environments_project_check;
ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_project_check;
ALTER TABLE project_jira_settings DROP CONSTRAINT IF EXISTS project_jira_settings_project_check;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'categories_project_fkey') THEN
    ALTER TABLE categories ADD CONSTRAINT categories_project_fkey FOREIGN KEY (project) REFERENCES projects(key);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_environments_project_fkey') THEN
    ALTER TABLE project_environments ADD CONSTRAINT project_environments_project_fkey FOREIGN KEY (project) REFERENCES projects(key);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issues_project_fkey') THEN
    ALTER TABLE issues ADD CONSTRAINT issues_project_fkey FOREIGN KEY (project) REFERENCES projects(key);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_jira_settings_project_fkey') THEN
    ALTER TABLE project_jira_settings ADD CONSTRAINT project_jira_settings_project_fkey FOREIGN KEY (project) REFERENCES projects(key);
  END IF;
END $$;
