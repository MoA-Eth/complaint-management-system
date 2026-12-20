-- Executives make the final decision on every case, staff get in-system notifications, and
-- investigators can add files to their cases (BRD sections 10 and 12).

-- CreateEnum
CREATE TYPE "decision_outcome" AS ENUM ('UPHELD', 'NOT_UPHELD');

-- CreateEnum
CREATE TYPE "decision_action" AS ENUM ('DISCIPLINARY', 'RECOVERY', 'ADMINISTRATIVE', 'EXTERNAL_REFERRAL');

-- CreateEnum
CREATE TYPE "notification_kind" AS ENUM ('NEW_COMPLAINT', 'ASSIGNED', 'RESOLUTION_PROPOSED', 'RESOLUTION_APPROVED', 'SENT_BACK', 'REOPENED', 'AWAITING_DECISION', 'DECISION_MADE', 'MORE_INVESTIGATION');

-- AlterEnum


ALTER TYPE "complaint_status" ADD VALUE 'AWAITING_DECISION';
ALTER TYPE "complaint_status" ADD VALUE 'DECISION_MADE';

-- AlterTable
ALTER TABLE "complaint" ADD COLUMN     "decided_at" TIMESTAMPTZ(3),
ADD COLUMN     "decided_by_id" UUID,
ADD COLUMN     "decision_actions" "decision_action"[],
ADD COLUMN     "decision_outcome" "decision_outcome",
ADD COLUMN     "decision_reason" TEXT,
ADD COLUMN     "referred_to" VARCHAR(300);

-- AlterTable
ALTER TABLE "complaint_attachment" ADD COLUMN     "uploaded_by_id" UUID;

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "kind" "notification_kind" NOT NULL,
    "complaint_id" UUID NOT NULL,
    "reference_number" VARCHAR(32) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read_at" TIMESTAMPTZ(3),

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_recipient_id_created_at_idx" ON "notification"("recipient_id", "created_at");

-- CreateIndex
CREATE INDEX "notification_recipient_id_read_at_idx" ON "notification"("recipient_id", "read_at");

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_attachment" ADD CONSTRAINT "complaint_attachment_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "staff_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

