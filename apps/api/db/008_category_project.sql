-- Categories belong to a project. Existing categories default to Digital.
ALTER TABLE categories ADD COLUMN IF NOT EXISTS project text NOT NULL DEFAULT 'digital';

ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_name_key;
ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_project_check;
ALTER TABLE categories ADD CONSTRAINT categories_project_check CHECK (project IN ('digital', 'cbs', 'bpc'));

CREATE UNIQUE INDEX IF NOT EXISTS categories_project_name_unique ON categories (project, name);
CREATE INDEX IF NOT EXISTS categories_project_idx ON categories (project);
