-- Assign complaints to any active staff investigator.
ALTER TABLE "complaint"
    ADD COLUMN "assignee_id" UUID;

CREATE INDEX "complaint_assignee_id_idx"
    ON "complaint"("assignee_id");

ALTER TABLE "complaint"
    ADD CONSTRAINT "complaint_assignee_id_fkey"
    FOREIGN KEY ("assignee_id") REFERENCES "staff_user"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
