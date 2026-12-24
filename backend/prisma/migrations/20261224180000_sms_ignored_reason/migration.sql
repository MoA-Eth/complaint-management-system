-- Why an incoming SMS was not answered: REPEAT (the same text from the same number within 10
-- minutes) or HOURLY_LIMIT (too many from one number). Null for messages that were answered.
ALTER TABLE "sms_message" ADD COLUMN "ignored_reason" VARCHAR(16);
