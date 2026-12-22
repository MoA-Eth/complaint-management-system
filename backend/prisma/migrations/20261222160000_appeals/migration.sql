-- Appeals: the complainant can ask for the outcome to be looked at again, once, within a window.
ALTER TYPE "notification_kind" ADD VALUE 'APPEAL_RECEIVED';

ALTER TABLE "complaint"
  ADD COLUMN "appealed_at" TIMESTAMPTZ(3),
  ADD COLUMN "appeal_reason" VARCHAR(4000),
  ADD COLUMN "appeal_response" VARCHAR(2000);
