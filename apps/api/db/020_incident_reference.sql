-- Store the incident reference in the database and keep it unique.
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS reference text;

UPDATE incidents
SET reference = lpad(id::text, 4, '0') || '.' || to_char(created_at, 'YY') || '/IT'
WHERE reference IS NULL;

ALTER TABLE incidents ALTER COLUMN reference SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS incidents_reference_idx ON incidents (reference);

CREATE OR REPLACE FUNCTION set_incident_reference() RETURNS trigger AS $$
BEGIN
  IF NEW.reference IS NULL THEN
    NEW.reference := lpad(NEW.id::text, 4, '0') || '.' || to_char(NEW.created_at, 'YY') || '/IT';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS incidents_set_reference ON incidents;
CREATE TRIGGER incidents_set_reference
  BEFORE INSERT ON incidents
  FOR EACH ROW
  EXECUTE FUNCTION set_incident_reference();
