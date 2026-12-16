-- Per-project incident log: outage times, impact and optional loss cost.
CREATE TABLE IF NOT EXISTS incidents (
  id              bigserial PRIMARY KEY,
  project         text NOT NULL REFERENCES projects(key),
  title           text NOT NULL,
  started_at      timestamptz NOT NULL,
  ended_at        timestamptz,
  system_effect   text NOT NULL DEFAULT 'none'
                  CHECK (system_effect IN ('none', 'degraded', 'partial_outage', 'full_outage')),
  customer_effect text NOT NULL DEFAULT 'none'
                  CHECK (customer_effect IN ('none', 'minor', 'major', 'critical')),
  has_cost        boolean NOT NULL DEFAULT false,
  cost_amount     numeric(14, 2) CHECK (cost_amount >= 0),
  notes           text,
  created_by      bigint REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (ended_at IS NULL OR ended_at >= started_at),
  CHECK (
    (has_cost = false AND cost_amount IS NULL) OR
    (has_cost = true AND cost_amount IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS incidents_project_idx ON incidents (project, started_at DESC);
CREATE INDEX IF NOT EXISTS incidents_started_idx ON incidents (started_at DESC);
