ALTER TABLE "complaint"
ADD COLUMN "decision_recommendation" VARCHAR(4000);

ALTER TABLE "complaint_attachment"
ADD COLUMN "label" VARCHAR(500);