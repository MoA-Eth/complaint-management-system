-- AlterEnum
ALTER TYPE "notification_kind" ADD VALUE 'COMMITTEE_ADDED';

-- AlterTable
ALTER TABLE "category" ADD COLUMN     "committee_by_default" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "staff_user" ADD COLUMN     "job_title" VARCHAR(80);

-- CreateTable
CREATE TABLE "complaint_member" (
    "complaint_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "added_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_member_pkey" PRIMARY KEY ("complaint_id","staff_id")
);

-- CreateIndex
CREATE INDEX "complaint_member_staff_id_idx" ON "complaint_member"("staff_id");

-- AddForeignKey
ALTER TABLE "complaint_member" ADD CONSTRAINT "complaint_member_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_member" ADD CONSTRAINT "complaint_member_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_member" ADD CONSTRAINT "complaint_member_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

