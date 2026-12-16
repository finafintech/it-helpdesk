-- Names of the people who acknowledge the incident report.
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS acknowledgements text[] NOT NULL DEFAULT '{}';
