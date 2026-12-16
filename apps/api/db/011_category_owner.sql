ALTER TABLE categories ADD COLUMN IF NOT EXISTS owner_id bigint REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS categories_owner_idx ON categories(owner_id);
