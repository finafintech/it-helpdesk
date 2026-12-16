ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
UPDATE users SET role = 'pjowner' WHERE role = 'agent';
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('requester', 'pjowner', 'admin'));
