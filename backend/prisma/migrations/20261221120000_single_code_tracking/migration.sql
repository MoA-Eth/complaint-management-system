-- Complainants check a report with the tracking code alone. The code's first 4 characters, which
-- are not secret, find the report; the rest is checked against the stored hash. Reports from before
-- this change have no lookup key and get one when staff give them a new tracking code.
ALTER TABLE "complaint" ADD COLUMN "tracking_lookup" VARCHAR(8);

CREATE INDEX "complaint_tracking_lookup_idx" ON "complaint"("tracking_lookup");
