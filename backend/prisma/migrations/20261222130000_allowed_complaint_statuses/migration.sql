-- Replace complaint_status with the nine statuses used by the application.
ALTER TABLE "complaint" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "complaint"
  ALTER COLUMN "status" TYPE TEXT
  USING "status"::text;

UPDATE "complaint"
SET "status" = CASE "status"
  WHEN 'UNDER_REVIEW' THEN 'REGISTERED'
  WHEN 'AWAITING_INFORMATION' THEN 'UNDER_INVESTIGATION'
  WHEN 'RESOLUTION_PROPOSED' THEN 'AWAITING_DECISION'
  WHEN 'DECISION_MADE' THEN 'AWAITING_DECISION'
  WHEN 'RESOLVED' THEN 'CLOSED'
  WHEN 'ESCALATED' THEN 'UNDER_INVESTIGATION'
  WHEN 'WITHDRAWN' THEN 'REJECTED'
  WHEN 'DUPLICATE' THEN 'REJECTED'
  WHEN 'APPEALED' THEN 'REOPENED'
  ELSE "status"
END;

CREATE TYPE "complaint_status_new" AS ENUM (
  'SUBMITTED',
  'REGISTERED',
  'UNDER_INVESTIGATION',
  'ASSIGNED',
  'CLOSED',
  'AWAITING_DECISION',
  'REOPENED',
  'REJECTED',
  'REFERRED'
);

ALTER TABLE "complaint"
  ALTER COLUMN "status" TYPE "complaint_status_new"
  USING "status"::"complaint_status_new";

DROP TYPE "complaint_status";
ALTER TYPE "complaint_status_new" RENAME TO "complaint_status";

ALTER TABLE "complaint"
  ALTER COLUMN "status" SET DEFAULT 'SUBMITTED';
