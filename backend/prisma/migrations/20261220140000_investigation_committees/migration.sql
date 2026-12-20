ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'LAWYER';
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'COMMITTEE';

CREATE TABLE IF NOT EXISTS "complaint_committee" (
  "id" UUID NOT NULL,
  "complaint_id" UUID NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "chair_id" UUID NOT NULL,
  "decision" VARCHAR(5000),
  "decision_outcome" VARCHAR(30),
  "decision_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "complaint_committee_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "complaint_committee_complaint_id_key" UNIQUE ("complaint_id")
);

CREATE TABLE IF NOT EXISTS "complaint_committee_member" (
  "committee_id" UUID NOT NULL,
  "staff_id" UUID NOT NULL,
  CONSTRAINT "complaint_committee_member_pkey" PRIMARY KEY ("committee_id", "staff_id")
);

CREATE INDEX IF NOT EXISTS "complaint_committee_member_staff_id_idx"
  ON "complaint_committee_member"("staff_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'complaint_committee_complaint_id_fkey') THEN
    ALTER TABLE "complaint_committee" ADD CONSTRAINT "complaint_committee_complaint_id_fkey"
      FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'complaint_committee_chair_id_fkey') THEN
    ALTER TABLE "complaint_committee" ADD CONSTRAINT "complaint_committee_chair_id_fkey"
      FOREIGN KEY ("chair_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'complaint_committee_member_committee_id_fkey') THEN
    ALTER TABLE "complaint_committee_member" ADD CONSTRAINT "complaint_committee_member_committee_id_fkey"
      FOREIGN KEY ("committee_id") REFERENCES "complaint_committee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'complaint_committee_member_staff_id_fkey') THEN
    ALTER TABLE "complaint_committee_member" ADD CONSTRAINT "complaint_committee_member_staff_id_fkey"
      FOREIGN KEY ("staff_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
