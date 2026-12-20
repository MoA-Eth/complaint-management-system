-- CreateEnum
CREATE TYPE "committee_opinion" AS ENUM ('AGREE', 'AGREE_WITH_CONDITIONS', 'DISAGREE');

-- AlterEnum
ALTER TYPE "notification_kind" ADD VALUE 'OPINION_GIVEN';

-- AlterTable
ALTER TABLE "complaint_member" ADD COLUMN     "opinion" "committee_opinion",
ADD COLUMN     "opinion_at" TIMESTAMPTZ(3),
ADD COLUMN     "opinion_note" VARCHAR(2000);

