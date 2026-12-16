-- Related teams recorded on an incident (Finance, Manager, Accounting, IT).
ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS related_teams text[] NOT NULL DEFAULT '{}';
