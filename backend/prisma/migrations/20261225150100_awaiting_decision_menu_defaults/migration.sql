-- Senior managers had the menu before it became a permission. Separate from the enum change,
-- which must commit first.
INSERT INTO "role_permission" ("role", "permission") VALUES
  ('SENIOR_MANAGER', 'AWAITING_DECISION_MENU')
ON CONFLICT DO NOTHING;
