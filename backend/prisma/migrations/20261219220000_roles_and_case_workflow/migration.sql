-- Six staff roles, work units for staff, assignment and resolution of cases, internal notes.
-- AlterEnum


ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'INVESTIGATOR';
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'SUPERVISOR';
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'AUDITOR';
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'VIEWER';

-- AlterTable
ALTER TABLE "complaint" ADD COLUMN IF NOT EXISTS "assignee_id" UUID,
ADD COLUMN IF NOT EXISTS "closed_at" TIMESTAMPTZ(3),
ADD COLUMN IF NOT EXISTS "public_response" VARCHAR(2000),
ADD COLUMN IF NOT EXISTS "resolution_summary" TEXT,
ADD COLUMN IF NOT EXISTS "resolved_at" TIMESTAMPTZ(3),
ADD COLUMN IF NOT EXISTS "responsible_unit_id" UUID;

-- AlterTable
ALTER TABLE "staff_user" ADD COLUMN IF NOT EXISTS "work_unit_id" UUID;

-- CreateTable
CREATE TABLE IF NOT EXISTS "complaint_note" (
    "id" UUID NOT NULL,
    "complaint_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "action" VARCHAR(40),
    "body" VARCHAR(4000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "complaint_note_complaint_id_created_at_idx" ON "complaint_note"("complaint_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "complaint_assignee_id_idx" ON "complaint"("assignee_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "complaint_responsible_unit_id_idx" ON "complaint"("responsible_unit_id");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'complaint_responsible_unit_id_fkey') THEN
    ALTER TABLE "complaint" ADD CONSTRAINT "complaint_responsible_unit_id_fkey" FOREIGN KEY ("responsible_unit_id") REFERENCES "work_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'complaint_note_complaint_id_fkey') THEN
    ALTER TABLE "complaint_note" ADD CONSTRAINT "complaint_note_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'complaint_note_author_id_fkey') THEN
    ALTER TABLE "complaint_note" ADD CONSTRAINT "complaint_note_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'staff_user_work_unit_id_fkey') THEN
    ALTER TABLE "staff_user" ADD CONSTRAINT "staff_user_work_unit_id_fkey" FOREIGN KEY ("work_unit_id") REFERENCES "work_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

