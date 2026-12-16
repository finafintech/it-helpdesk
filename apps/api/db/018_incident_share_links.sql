-- Public read-only links for incident reports.
CREATE TABLE IF NOT EXISTS incident_share_links (
  id              bigserial PRIMARY KEY,
  incident_id     bigint NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  token_hash      text NOT NULL UNIQUE,
  token_encrypted text NOT NULL,
  expires_at      timestamptz NOT NULL,
  revoked_at      timestamptz,
  created_by      bigint REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS incident_share_links_incident_idx
  ON incident_share_links (incident_id, expires_at);
