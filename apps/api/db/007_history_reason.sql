-- Cancellation reason is stored on the status-change history row.
ALTER TABLE issue_history ADD COLUMN IF NOT EXISTS reason text;
