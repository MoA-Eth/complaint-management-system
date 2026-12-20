-- Six staff roles, work units for staff, assignment and resolution of cases, internal notes.
-- AlterEnum


ALTER TYPE "staff_role" ADD VALUE 'INVESTIGATOR';
ALTER TYPE "staff_role" ADD VALUE 'SUPERVISOR';
ALTER TYPE "staff_role" ADD VALUE 'AUDITOR';
ALTER TYPE "staff_role" ADD VALUE 'VIEWER';

-- AlterTable
ALTER TABLE "complaint" ADD COLUMN     "assignee_id" UUID,
ADD COLUMN     "closed_at" TIMESTAMPTZ(3),
ADD COLUMN     "public_response" VARCHAR(2000),
ADD COLUMN     "resolution_summary" TEXT,
ADD COLUMN     "resolved_at" TIMESTAMPTZ(3),
ADD COLUMN     "responsible_unit_id" UUID;

-- AlterTable
ALTER TABLE "staff_user" ADD COLUMN     "work_unit_id" UUID;

-- CreateTable
CREATE TABLE "complaint_note" (
    "id" UUID NOT NULL,
    "complaint_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "action" VARCHAR(40),
    "body" VARCHAR(4000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "complaint_note_complaint_id_created_at_idx" ON "complaint_note"("complaint_id", "created_at");

-- CreateIndex
CREATE INDEX "complaint_assignee_id_idx" ON "complaint"("assignee_id");

-- CreateIndex
CREATE INDEX "complaint_responsible_unit_id_idx" ON "complaint"("responsible_unit_id");

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_responsible_unit_id_fkey" FOREIGN KEY ("responsible_unit_id") REFERENCES "work_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_note" ADD CONSTRAINT "complaint_note_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_note" ADD CONSTRAINT "complaint_note_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_user" ADD CONSTRAINT "staff_user_work_unit_id_fkey" FOREIGN KEY ("work_unit_id") REFERENCES "work_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

