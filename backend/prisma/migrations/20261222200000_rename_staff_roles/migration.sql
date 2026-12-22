-- Role codes now match the role names: OFFICER is the team lead, INVESTIGATOR the case officer and
-- VIEWER the senior manager. RENAME VALUE keeps every stored row (staff_user.role,
-- role_permission.role) as it is. Older audit entries keep the old codes in their JSON; the
-- audit log cannot be changed, and the app reads those codes under the new names.
ALTER TYPE "staff_role" RENAME VALUE 'OFFICER' TO 'TEAM_LEAD';
ALTER TYPE "staff_role" RENAME VALUE 'INVESTIGATOR' TO 'CASE_OFFICER';
ALTER TYPE "staff_role" RENAME VALUE 'VIEWER' TO 'SENIOR_MANAGER';
