-- US-014: organisational levels and a parent for each work unit.
CREATE TYPE "work_unit_level" AS ENUM ('ORGANIZATION', 'DIRECTORATE', 'DEPARTMENT', 'REGION', 'BRANCH', 'UNIT');

ALTER TABLE "work_unit"
ADD COLUMN "level" "work_unit_level" NOT NULL DEFAULT 'DEPARTMENT',
ADD COLUMN "parent_id" UUID;

ALTER TABLE "work_unit"
ADD CONSTRAINT "work_unit_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "work_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "work_unit_parent_id_idx" ON "work_unit"("parent_id");
