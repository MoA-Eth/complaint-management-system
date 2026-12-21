-- Two kinds of report: a complaint about a service (ቅሬታ) and a whistleblower tip (ጥቆማ).
-- Every existing report came through the tip-off form, so existing reports are tips.

-- CreateEnum
CREATE TYPE "report_kind" AS ENUM ('COMPLAINT', 'TIP');

-- AlterTable
ALTER TABLE "category" ADD COLUMN     "kind" "report_kind" NOT NULL DEFAULT 'TIP';

-- AlterTable: a tip needs only its description, so the other questions can be left unanswered.
ALTER TABLE "complaint" ADD COLUMN     "kind" "report_kind" NOT NULL DEFAULT 'TIP',
ALTER COLUMN "work_unit_id" DROP NOT NULL,
ALTER COLUMN "incident_status" DROP NOT NULL,
ALTER COLUMN "evidence" DROP NOT NULL,
ALTER COLUMN "has_witnesses" DROP NOT NULL,
ALTER COLUMN "reported_elsewhere" DROP NOT NULL,
ALTER COLUMN "has_conflict_of_interest" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "complaint_kind_idx" ON "complaint"("kind");

-- The general categories from before the tip-off form become complaint types. Four of them are
-- shown on the complaint form as a short list; complainants describe anything else under Other.
-- The Amharic names are a first draft for review.
UPDATE "category" SET "kind" = 'COMPLAINT', "updated_at" = now() WHERE "code" NOT LIKE 'TIP.%';

UPDATE "category" AS c SET "is_active" = true, "name_am" = v.name_am, "updated_at" = now()
FROM (VALUES
  ('SERVICE_DELIVERY', 'የአገልግሎት አሰጣጥ'),
  ('STAFF_CONDUCT',    'የሠራተኞች ሥነ ምግባር'),
  ('FINANCIAL',        'ክፍያ እና ገንዘብ ነክ ጉዳዮች'),
  ('SYSTEM',           'ሲስተም ወይም ቴክኖሎጂ')
) AS v(code, name_am)
WHERE c."code" = v.code AND c."parent_id" IS NULL;

-- Their subcategories stay hidden, so each of the four is chosen directly.
UPDATE "category" SET "is_active" = false, "updated_at" = now()
WHERE "kind" = 'COMPLAINT' AND "parent_id" IS NOT NULL;
