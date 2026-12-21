-- Email copies of staff notifications: when each was emailed.
ALTER TABLE "notification" ADD COLUMN "emailed_at" TIMESTAMPTZ(3);

CREATE INDEX "notification_emailed_at_created_at_idx" ON "notification"("emailed_at", "created_at");
