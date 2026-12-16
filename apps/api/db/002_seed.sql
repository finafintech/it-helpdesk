-- Demo seed data. Passwords: Admin!@Fina67 / Agent123! / Requester123!
INSERT INTO users (email, name, password_hash, role) VALUES
  ('admin@example.com', 'Avery Admin', 'scrypt$e716fb4a48b60d29dcb12d9c4c4cf2ca$137e73c732c93959a6e510049ae6983be612ec1c4891632d3ef60db5b7c9dbaa55e09b74241f999754d0be983d2212655d9a285b4821e23dd75e69205c907000', 'admin'),
  ('agent@example.com', 'Morgan Agent', 'scrypt$640461e5c08cfd0a32b09c133375706c$c51732957f0f98cc0776417889ec6797b7c775ee4cdea3b92fc315095899c85529043ed472e5f9927c377a5737c4b23201e53242310adc7348c1c6b008144bc3', 'pjowner'),
  ('requester@example.com', 'Riley Requester', 'scrypt$604f33d4099a8de793ec0b69def02519$b01836baec350299765366921992707cc452e0d3b0525f749f5a28eecb59471540d45321e91497c030cc4c16043ec9b1558d0731f3947962c6162fa55c2d15c2', 'requester')
ON CONFLICT (email) DO NOTHING;

INSERT INTO projects (key, name) VALUES
  ('digital', 'Digital'),
  ('cbs', 'CBS'),
  ('bpc', 'BPC')
ON CONFLICT (key) DO NOTHING;

INSERT INTO categories (name, description) VALUES
  ('Hardware', 'Laptops, monitors, peripherals and device faults'),
  ('Software', 'Applications, licences and installation problems'),
  ('Network', 'Connectivity, VPN and Wi-Fi issues'),
  ('Access & Accounts', 'Passwords, permissions and account access'),
  ('Other', 'Anything that does not fit another category')
ON CONFLICT (project, name) DO NOTHING;

INSERT INTO project_environments (project, key, name) VALUES
  ('digital', 'production', 'Production'),
  ('digital', 'uat', 'UAT'),
  ('cbs', 'production', 'Production'),
  ('cbs', 'uat', 'UAT'),
  ('bpc', 'production', 'Production'),
  ('bpc', 'uat', 'UAT')
ON CONFLICT (project, key) DO NOTHING;

INSERT INTO issues (subject, description, category_id, priority, environment, project, status, requester_id, assignee_id, created_at, updated_at)
SELECT v.subject, v.description,
       (SELECT id FROM categories WHERE name = v.category),
       v.priority, v.environment, v.project, v.status,
       (SELECT id FROM users WHERE email = 'requester@example.com'),
       (SELECT id FROM users WHERE email = v.assignee),
       now() - v.age, now() - v.age
FROM (VALUES
  ('Laptop will not connect to office Wi-Fi',
   'Since this morning my laptop connects to the guest network but not the corporate Wi-Fi. I have restarted it twice. Other devices on my desk connect fine.',
   'Network', 'high', 'production', 'digital', 'in_progress', 'agent@example.com', interval '2 days'),
  ('Request: second monitor for design work',
   'I would like a second 27-inch monitor for design reviews. Current setup is a single 24-inch screen.',
   'Hardware', 'low', 'uat', 'cbs', 'submitted', NULL, interval '1 day'),
  ('Finance app crashes when exporting to Excel',
   'The finance reporting app closes without an error when I choose Export to Excel. CSV export works. This blocks the monthly close.',
   'Software', 'critical', 'production', 'bpc', 'resolved', 'agent@example.com', interval '5 days')
) AS v(subject, description, category, priority, environment, project, status, assignee, age)
WHERE NOT EXISTS (SELECT 1 FROM issues);

INSERT INTO issue_history (issue_id, actor_id, action, field, from_value, to_value)
SELECT i.id, i.requester_id, 'created', NULL, NULL, NULL
FROM issues i
WHERE NOT EXISTS (SELECT 1 FROM issue_history);

INSERT INTO issue_history (issue_id, actor_id, action, field, from_value, to_value)
SELECT i.id, (SELECT id FROM users WHERE email = 'agent@example.com'), 'status_changed', 'status', 'in_review', i.status
FROM issues i
WHERE i.status <> 'submitted'
  AND NOT EXISTS (SELECT 1 FROM issue_history h WHERE h.issue_id = i.id AND h.action = 'status_changed');
