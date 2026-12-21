-- What legal officers may do to start with; administrators can change it on the Roles screen.
INSERT INTO "role_permission" ("role", "permission") VALUES
  ('LAWYER', 'SEE_REPORTER_IDENTITY'),
  ('LAWYER', 'ADD_NOTES'),
  ('LAWYER', 'JOIN_COMMITTEE')
ON CONFLICT DO NOTHING;
