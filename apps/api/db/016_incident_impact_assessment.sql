-- Impact assessment values for each incident area.
ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS impact_assessment jsonb NOT NULL DEFAULT '{}'::jsonb;
