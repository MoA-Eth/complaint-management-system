-- The roles that could use Decision response before it became a permission. Administrators
-- can switch it off on the Roles screen. Separate from the enum change, which must commit first.
INSERT INTO "role_permission" ("role", "permission") VALUES
  ('CASE_OFFICER', 'RECORD_PAPER_DECISION'),
  ('AUDITOR', 'RECORD_PAPER_DECISION')
ON CONFLICT DO NOTHING;
