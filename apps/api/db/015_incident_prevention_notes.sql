-- Split incident notes into control and prevention sections.
ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS prevention_notes text;
