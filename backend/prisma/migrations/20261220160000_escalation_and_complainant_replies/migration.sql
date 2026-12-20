-- Escalation as cases near and pass their target date, and the complainant's answers to
-- requests for information (BRD sections 10 and 11).

-- AlterEnum


ALTER TYPE "notification_kind" ADD VALUE 'DUE_SOON';
ALTER TYPE "notification_kind" ADD VALUE 'OVERDUE';
ALTER TYPE "notification_kind" ADD VALUE 'INFO_RECEIVED';

-- AlterTable
ALTER TABLE "complaint" ADD COLUMN     "escalated_at" TIMESTAMPTZ(3),
ADD COLUMN     "info_request" VARCHAR(2000),
ADD COLUMN     "sla_warned_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "complainant_reply" (
    "id" UUID NOT NULL,
    "complaint_id" UUID NOT NULL,
    "question" VARCHAR(2000) NOT NULL,
    "body" VARCHAR(4000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complainant_reply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "complainant_reply_complaint_id_created_at_idx" ON "complainant_reply"("complaint_id", "created_at");

-- AddForeignKey
ALTER TABLE "complainant_reply" ADD CONSTRAINT "complainant_reply_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

