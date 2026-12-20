-- The Supervisor role is gone: complaint officers assign, approve and return cases.
-- Anyone who was a supervisor becomes a complaint officer and leaves their work unit.
UPDATE "staff_user" SET "role" = 'OFFICER', "work_unit_id" = NULL WHERE "role" = 'SUPERVISOR';

-- AlterEnum
CREATE TYPE "staff_role_new" AS ENUM ('OFFICER', 'ADMIN', 'INVESTIGATOR', 'AUDITOR', 'VIEWER', 'LAWYER', 'COMMITTEE');
ALTER TABLE "staff_user" ALTER COLUMN "role" TYPE "staff_role_new" USING ("role"::text::"staff_role_new");
ALTER TYPE "staff_role" RENAME TO "staff_role_old";
ALTER TYPE "staff_role_new" RENAME TO "staff_role";
DROP TYPE "staff_role_old";
