-- CreateEnum
CREATE TYPE "staff_permission" AS ENUM ('VIEW_DASHBOARD', 'VIEW_REPORTS', 'VIEW_AUDIT_LOG', 'READ_ALL_CASES', 'SEE_REPORTER_IDENTITY', 'ADD_NOTES', 'JOIN_COMMITTEE');

-- CreateTable
CREATE TABLE "role_permission" (
    "role" "staff_role" NOT NULL,
    "permission" "staff_permission" NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("role","permission")
);

-- What each role could do before permissions became configurable.
INSERT INTO "role_permission" ("role", "permission") VALUES
  ('OFFICER', 'VIEW_DASHBOARD'),
  ('OFFICER', 'VIEW_REPORTS'),
  ('OFFICER', 'READ_ALL_CASES'),
  ('OFFICER', 'SEE_REPORTER_IDENTITY'),
  ('OFFICER', 'ADD_NOTES'),
  ('INVESTIGATOR', 'SEE_REPORTER_IDENTITY'),
  ('INVESTIGATOR', 'ADD_NOTES'),
  ('INVESTIGATOR', 'JOIN_COMMITTEE'),
  ('AUDITOR', 'VIEW_DASHBOARD'),
  ('AUDITOR', 'VIEW_REPORTS'),
  ('AUDITOR', 'VIEW_AUDIT_LOG'),
  ('AUDITOR', 'READ_ALL_CASES'),
  ('AUDITOR', 'JOIN_COMMITTEE'),
  ('VIEWER', 'VIEW_DASHBOARD'),
  ('VIEWER', 'VIEW_REPORTS'),
  ('VIEWER', 'READ_ALL_CASES'),
  ('VIEWER', 'SEE_REPORTER_IDENTITY'),
  ('VIEWER', 'ADD_NOTES');
