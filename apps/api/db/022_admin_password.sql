-- Rotate the seeded administrator password. Safe to run on existing databases.
UPDATE users
SET password_hash = 'scrypt$e716fb4a48b60d29dcb12d9c4c4cf2ca$137e73c732c93959a6e510049ae6983be612ec1c4891632d3ef60db5b7c9dbaa55e09b74241f999754d0be983d2212655d9a285b4821e23dd75e69205c907000'
WHERE email = 'admin@example.com';
