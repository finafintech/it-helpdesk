-- One ticket, one link: the same token is used for requester intake, the waiting
-- state and vendor access. Tokens are stored hashed for lookup and encrypted so
-- the helpdesk can re-copy the same link later.

ALTER TABLE share_links ADD COLUMN IF NOT EXISTS vendor_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE share_links ADD COLUMN IF NOT EXISTS token_encrypted text;

ALTER TABLE share_links DROP CONSTRAINT IF EXISTS share_links_kind_check;
ALTER TABLE share_links ADD CONSTRAINT share_links_kind_check
  CHECK (kind IN ('requester', 'vendor', 'ticket'));
