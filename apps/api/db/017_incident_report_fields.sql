-- Checklist fields printed on the incident report.
ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS report_status text NOT NULL DEFAULT 'investigating'
    CHECK (report_status IN ('draft', 'investigating', 'closed')),
  ADD COLUMN IF NOT EXISTS incident_types text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS impact_level text NOT NULL DEFAULT 'low'
    CHECK (impact_level IN ('low', 'medium', 'high', 'highest')),
  ADD COLUMN IF NOT EXISTS reputation_impacts text[] NOT NULL DEFAULT '{}';

UPDATE incidents
SET report_status = CASE WHEN ended_at IS NULL THEN 'investigating' ELSE 'closed' END;

UPDATE incidents
SET impact_level = CASE system_effect
  WHEN 'full_outage' THEN 'highest'
  WHEN 'partial_outage' THEN 'high'
  WHEN 'degraded' THEN 'medium'
  ELSE 'low'
END;
