-- Priority and target resolution dates (BRD sections 8 and 11).

-- CreateEnum
CREATE TYPE "priority" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- AlterTable
ALTER TABLE "complaint" ADD COLUMN     "due_at" TIMESTAMPTZ(3),
ADD COLUMN     "priority" "priority",
ADD COLUMN     "sla_paused_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "service_level" (
    "priority" "priority" NOT NULL,
    "resolution_days" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "service_level_pkey" PRIMARY KEY ("priority"),
    CONSTRAINT "service_level_resolution_days_check" CHECK ("resolution_days" BETWEEN 1 AND 365)
);

-- CreateTable
CREATE TABLE "public_holiday" (
    "date" DATE NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "public_holiday_pkey" PRIMARY KEY ("date")
);

-- CreateIndex
CREATE INDEX "complaint_due_at_idx" ON "complaint"("due_at");

-- The BRD's example targets, in working days; administrators can change them.
INSERT INTO "service_level" ("priority", "resolution_days", "updated_at") VALUES
  ('CRITICAL', 1, CURRENT_TIMESTAMP),
  ('HIGH', 3, CURRENT_TIMESTAMP),
  ('MEDIUM', 7, CURRENT_TIMESTAMP),
  ('LOW', 15, CURRENT_TIMESTAMP);

-- Cases already past registration get Medium priority, due nine calendar days after receipt
-- (about seven working days; staff can change the priority, which works the date out again).
UPDATE "complaint"
SET "priority" = 'MEDIUM', "due_at" = "received_at" + INTERVAL '9 days'
WHERE "status" NOT IN ('SUBMITTED');
