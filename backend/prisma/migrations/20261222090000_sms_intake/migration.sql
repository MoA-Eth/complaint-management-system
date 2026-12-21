-- SMS intake through the operator's SMS centre. No phone numbers, hashes of them, or message text
-- are stored here.

-- CreateEnum
CREATE TYPE "sms_direction" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "sms_request" AS ENUM ('TIP', 'COMPLAINT', 'STATUS', 'HELP', 'IGNORED');

-- CreateTable
CREATE TABLE "sms_message" (
    "id" UUID NOT NULL,
    "direction" "sms_direction" NOT NULL,
    "request" "sms_request",
    "complaint_id" UUID,
    "smsc_message_id" VARCHAR(65),
    "delivery_status" VARCHAR(16),
    "parts" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sms_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sms_message_created_at_idx" ON "sms_message"("created_at");

-- CreateIndex
CREATE INDEX "sms_message_smsc_message_id_idx" ON "sms_message"("smsc_message_id");

-- A complaint sent by SMS has the sender's number but no name: staff ask for the name when they
-- call back. Every other identified complaint still needs a name and its contact details.
ALTER TABLE "complaint" DROP CONSTRAINT "complaint_identified_is_reachable";
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_identified_is_reachable" CHECK (
  "is_anonymous" OR (
    ("complainant_name" IS NOT NULL OR ("channel" = 'SMS' AND "complainant_phone" IS NOT NULL)) AND
    ("preferred_contact" <> 'SMS' OR ("complainant_phone" IS NOT NULL AND "sms_consent")) AND
    ("preferred_contact" <> 'EMAIL' OR "complainant_email" IS NOT NULL)
  )
);
