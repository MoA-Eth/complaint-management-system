-- The public form becomes the Ministry's corruption and maladministration tip-off form.
-- Existing reports are carried over: their category becomes their tip type, their old
-- title, region, location and office move into the description, and they are filed under a
-- "not recorded" work unit.

-- CreateEnum
CREATE TYPE "incident_status" AS ENUM ('COMPLETED', 'ONGOING');

-- CreateEnum
CREATE TYPE "evidence_availability" AS ENUM ('HAS_EVIDENCE', 'NO_EVIDENCE', 'KNOWS_LOCATION');

-- CreateTable
CREATE TABLE "work_unit" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "name_en" VARCHAR(150) NOT NULL,
    "name_am" VARCHAR(150),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "work_unit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "work_unit_code_key" ON "work_unit"("code");

-- Placeholder work units until the Ministry's official list is entered in Settings > Work units.
INSERT INTO "work_unit" ("id", "code", "name_en", "is_active", "sort_order", "updated_at") VALUES
  (gen_random_uuid(), 'MINISTER_OFFICE',     'Minister''s Office',                         true,  10, now()),
  (gen_random_uuid(), 'HUMAN_RESOURCES',     'Human Resource Management',                  true,  20, now()),
  (gen_random_uuid(), 'FINANCE_PROCUREMENT', 'Finance and Procurement',                    true,  30, now()),
  (gen_random_uuid(), 'PROPERTY_ADMIN',      'Property Administration',                    true,  40, now()),
  (gen_random_uuid(), 'AGRI_EXTENSION',      'Agricultural Extension',                     true,  50, now()),
  (gen_random_uuid(), 'REGIONAL_OFFICE',     'A regional or branch office',                true,  60, now()),
  (gen_random_uuid(), 'NOT_SURE',            'Not sure / other',                           true, 900, now()),
  (gen_random_uuid(), 'NOT_RECORDED',        'Not recorded (reports before the tip-off form)', false, 999, now());

-- Tip types from the form (question 1). All are sensitive: tips go to restricted handling.
INSERT INTO "category" ("id", "code", "name_en", "name_am", "is_sensitive", "sort_order", "updated_at") VALUES
  (gen_random_uuid(), 'TIP.EMBEZZLEMENT',         'Embezzlement or misappropriation of money or property', 'የገንዘብ ወይም የንብረት ምዝበራ / መሰወር',                      true, 10, now()),
  (gen_random_uuid(), 'TIP.BRIBERY',              'Asking for or accepting a bribe',                        'ጉቦ መጠየቅ ወይም መቀበል',                                   true, 20, now()),
  (gen_random_uuid(), 'TIP.ABUSE_OF_POWER',       'Abuse of power',                                         'በሥልጣን ያለአግባብ መገልገል',                                 true, 30, now()),
  (gen_random_uuid(), 'TIP.UNDUE_DELAY',          'Unjustified delay of a matter',                          'ያለአግባብ ጉዳይን ማጓተት',                                    true, 40, now()),
  (gen_random_uuid(), 'TIP.CONFLICT_OF_INTEREST', 'Conflict of interest',                                   'ጥቅምና ግጭት',                                             true, 50, now()),
  (gen_random_uuid(), 'TIP.PROCUREMENT_FRAUD',    'Fraud in procurement, tenders or property management',   'በግዥ፣ በጨረታ ወይም በንብረት አስተዳደር ላይ የሚፈጸም ማጭበርበር',     true, 60, now()),
  (gen_random_uuid(), 'TIP.DOCUMENT_FRAUD',       'Forging or falsifying documents or information',         'የሰነድ / የመረጃ ማዘር ወይም ማጭበርበር',                         true, 70, now());

-- The earlier general complaint categories stay for existing reports but leave the public form.
UPDATE "category" SET "is_active" = false, "updated_at" = now() WHERE "code" NOT LIKE 'TIP.%';

-- CreateTable
CREATE TABLE "complaint_tip_type" (
    "complaint_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,

    CONSTRAINT "complaint_tip_type_pkey" PRIMARY KEY ("complaint_id","category_id")
);

-- Existing reports keep their category as their tip type.
INSERT INTO "complaint_tip_type" ("complaint_id", "category_id")
SELECT "id", "category_id" FROM "complaint";

-- Their title, region, location and office move into the description, so nothing is lost.
UPDATE "complaint" SET "description" = concat_ws(E'\n\n',
  "subject",
  "description",
  'Region: ' || "region",
  'Location: ' || "location_detail",
  'Office or service: ' || "related_office"
);

-- AlterTable: new questions. Existing reports get the answers that claim nothing.
ALTER TABLE "complaint"
ADD COLUMN     "other_tip_type" VARCHAR(200),
ADD COLUMN     "work_unit_id" UUID,
ADD COLUMN     "occurred_on" DATE,
ADD COLUMN     "incident_status" "incident_status" NOT NULL DEFAULT 'COMPLETED',
ADD COLUMN     "suspect_names" VARCHAR(500),
ADD COLUMN     "suspect_work_unit_id" UUID,
ADD COLUMN     "estimated_loss_birr" DECIMAL(15,2),
ADD COLUMN     "harm_to_institution" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "harm_to_people" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "other_harm" VARCHAR(300),
ADD COLUMN     "evidence" "evidence_availability" NOT NULL DEFAULT 'NO_EVIDENCE',
ADD COLUMN     "evidence_note" VARCHAR(1000),
ADD COLUMN     "has_witnesses" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reported_elsewhere" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reported_elsewhere_to" VARCHAR(300),
ADD COLUMN     "has_conflict_of_interest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "declared_truthful" BOOLEAN NOT NULL DEFAULT false;

UPDATE "complaint" SET "work_unit_id" = (SELECT "id" FROM "work_unit" WHERE "code" = 'NOT_RECORDED');

-- New reports always answer these; the defaults above were only for the carried-over rows.
ALTER TABLE "complaint"
ALTER COLUMN "work_unit_id" SET NOT NULL,
ALTER COLUMN "incident_status" DROP DEFAULT,
ALTER COLUMN "evidence" DROP DEFAULT,
ALTER COLUMN "has_witnesses" DROP DEFAULT,
ALTER COLUMN "reported_elsewhere" DROP DEFAULT,
ALTER COLUMN "has_conflict_of_interest" DROP DEFAULT,
ALTER COLUMN "declared_truthful" DROP DEFAULT;

-- DropForeignKey
ALTER TABLE "complaint" DROP CONSTRAINT "complaint_category_id_fkey";

-- DropIndex
DROP INDEX "complaint_category_id_idx";

-- AlterTable
ALTER TABLE "complaint" DROP COLUMN "category_id",
DROP COLUMN "location_detail",
DROP COLUMN "region",
DROP COLUMN "related_office",
DROP COLUMN "subject";

-- CreateTable
CREATE TABLE "complaint_attachment" (
    "id" UUID NOT NULL,
    "complaint_id" UUID NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "media_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "storage_key" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "complaint_tip_type_category_id_idx" ON "complaint_tip_type"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "complaint_attachment_storage_key_key" ON "complaint_attachment"("storage_key");

-- CreateIndex
CREATE INDEX "complaint_attachment_complaint_id_idx" ON "complaint_attachment"("complaint_id");

-- CreateIndex
CREATE INDEX "complaint_work_unit_id_idx" ON "complaint"("work_unit_id");

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_work_unit_id_fkey" FOREIGN KEY ("work_unit_id") REFERENCES "work_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_suspect_work_unit_id_fkey" FOREIGN KEY ("suspect_work_unit_id") REFERENCES "work_unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_tip_type" ADD CONSTRAINT "complaint_tip_type_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_tip_type" ADD CONSTRAINT "complaint_tip_type_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_attachment" ADD CONSTRAINT "complaint_attachment_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules the application also enforces, kept in the database so no code path can break them.
-- A confidential report made on the tip-off form (declared_truthful) has a name and a phone
-- number. Reports from before the form keep the earlier rule (complaint_identified_is_reachable).
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_confidential_has_name_and_phone" CHECK (
  "is_anonymous" OR NOT "declared_truthful" OR
  ("complainant_name" IS NOT NULL AND "complainant_phone" IS NOT NULL)
);
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_estimated_loss_non_negative" CHECK (
  "estimated_loss_birr" IS NULL OR "estimated_loss_birr" >= 0
);
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_other_tip_type_not_blank" CHECK (
  "other_tip_type" IS NULL OR btrim("other_tip_type") <> ''
);
ALTER TABLE "complaint_attachment" ADD CONSTRAINT "complaint_attachment_size_positive" CHECK (
  "size_bytes" > 0
);
