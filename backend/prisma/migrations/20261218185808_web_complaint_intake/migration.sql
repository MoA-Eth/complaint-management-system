-- CreateEnum
CREATE TYPE "audit_actor_type" AS ENUM ('PUBLIC', 'STAFF', 'SYSTEM');

-- CreateEnum
CREATE TYPE "complaint_channel" AS ENUM ('WEB', 'SMS');

-- CreateEnum
CREATE TYPE "complaint_status" AS ENUM ('SUBMITTED', 'REGISTERED', 'UNDER_REVIEW', 'ASSIGNED', 'UNDER_INVESTIGATION', 'AWAITING_INFORMATION', 'RESOLUTION_PROPOSED', 'RESOLVED', 'CLOSED', 'ESCALATED', 'REOPENED', 'REJECTED', 'WITHDRAWN', 'DUPLICATE', 'REFERRED', 'APPEALED');

-- CreateEnum
CREATE TYPE "contact_method" AS ENUM ('SMS', 'EMAIL', 'NONE');

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_type" "audit_actor_type" NOT NULL,
    "actor_id" VARCHAR(64),
    "action" VARCHAR(80) NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" VARCHAR(64) NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(300),
    "request_id" VARCHAR(100),

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "parent_id" UUID,
    "name_en" VARCHAR(120) NOT NULL,
    "name_am" VARCHAR(120),
    "is_sensitive" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaint" (
    "id" UUID NOT NULL,
    "reference_number" VARCHAR(32) NOT NULL,
    "channel" "complaint_channel" NOT NULL,
    "status" "complaint_status" NOT NULL DEFAULT 'SUBMITTED',
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "category_id" UUID NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "region" VARCHAR(40) NOT NULL,
    "location_detail" VARCHAR(300),
    "related_office" VARCHAR(200),
    "is_anonymous" BOOLEAN NOT NULL,
    "complainant_name" VARCHAR(150),
    "complainant_phone" VARCHAR(16),
    "complainant_email" VARCHAR(254),
    "preferred_contact" "contact_method" NOT NULL DEFAULT 'NONE',
    "preferred_language" VARCHAR(8) NOT NULL DEFAULT 'en',
    "sms_consent" BOOLEAN NOT NULL DEFAULT false,
    "tracking_code_hash" VARCHAR(200) NOT NULL,
    "tracking_failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "tracking_locked_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "complaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reference_counter" (
    "scope" VARCHAR(40) NOT NULL,
    "last_value" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reference_counter_pkey" PRIMARY KEY ("scope")
);

-- CreateIndex
CREATE INDEX "audit_log_entity_type_entity_id_idx" ON "audit_log"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_occurred_at_idx" ON "audit_log"("occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "category_code_key" ON "category"("code");

-- CreateIndex
CREATE INDEX "category_parent_id_idx" ON "category"("parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "complaint_reference_number_key" ON "complaint"("reference_number");

-- CreateIndex
CREATE INDEX "complaint_status_idx" ON "complaint"("status");

-- CreateIndex
CREATE INDEX "complaint_category_id_idx" ON "complaint"("category_id");

-- CreateIndex
CREATE INDEX "complaint_received_at_idx" ON "complaint"("received_at");

-- AddForeignKey
ALTER TABLE "category" ADD CONSTRAINT "category_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------------------------
-- Hand-written below this line (not expressible in the Prisma schema).
-- ---------------------------------------------------------------------------------------------

-- BR-07: the audit trail is append-only. Reject UPDATE, DELETE and TRUNCATE for every role,
-- including the application's own database user.
CREATE FUNCTION "audit_log_reject_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "audit_log_no_update_delete"
  BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION "audit_log_reject_change"();

CREATE TRIGGER "audit_log_no_truncate"
  BEFORE TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION "audit_log_reject_change"();

-- BR-09: an anonymous complaint never stores the complainant's identity or contact details.
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_anonymous_has_no_identity" CHECK (
  NOT "is_anonymous" OR (
    "complainant_name" IS NULL AND "complainant_phone" IS NULL AND
    "complainant_email" IS NULL AND "preferred_contact" = 'NONE' AND NOT "sms_consent"
  )
);

-- An identified complaint has a name and the contact detail its preferred method needs.
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_identified_is_reachable" CHECK (
  "is_anonymous" OR (
    "complainant_name" IS NOT NULL AND
    ("preferred_contact" <> 'SMS' OR ("complainant_phone" IS NOT NULL AND "sms_consent")) AND
    ("preferred_contact" <> 'EMAIL' OR "complainant_email" IS NOT NULL)
  )
);

ALTER TABLE "reference_counter" ADD CONSTRAINT "reference_counter_positive" CHECK ("last_value" > 0);

-- Starting categories (BRD section 8 examples). Administrators will manage these from the staff
-- workspace; the complaints team should review names and add Amharic names before go-live.
INSERT INTO "category" ("id", "code", "name_en", "is_sensitive", "sort_order", "updated_at") VALUES
  (gen_random_uuid(), 'SERVICE_DELIVERY', 'Service delivery',   false, 10, now()),
  (gen_random_uuid(), 'STAFF_CONDUCT',    'Staff conduct',      false, 20, now()),
  (gen_random_uuid(), 'FINANCIAL',        'Financial',          false, 30, now()),
  (gen_random_uuid(), 'SYSTEM',           'System or technology', false, 40, now()),
  (gen_random_uuid(), 'PROCUREMENT',      'Procurement',        false, 50, now()),
  (gen_random_uuid(), 'FRAUD_CORRUPTION', 'Fraud or corruption', true, 60, now()),
  (gen_random_uuid(), 'OTHER',            'Other',              false, 90, now());

INSERT INTO "category" ("id", "code", "parent_id", "name_en", "is_sensitive", "sort_order", "updated_at")
SELECT gen_random_uuid(), sub.code, parent."id", sub.name_en, sub.is_sensitive, sub.sort_order, now()
FROM (VALUES
  ('SERVICE_DELIVERY', 'SERVICE_DELIVERY.DELAY',        'Service was delayed',                         false, 10),
  ('SERVICE_DELIVERY', 'SERVICE_DELIVERY.REFUSED',      'Service was refused',                         false, 20),
  ('SERVICE_DELIVERY', 'SERVICE_DELIVERY.QUALITY',      'Poor quality of service',                     false, 30),
  ('SERVICE_DELIVERY', 'SERVICE_DELIVERY.INFORMATION',  'Wrong or missing information',                false, 40),
  ('STAFF_CONDUCT',    'STAFF_CONDUCT.DISRESPECT',      'Rude or disrespectful behaviour',             false, 10),
  ('STAFF_CONDUCT',    'STAFF_CONDUCT.ABSENCE',         'Staff absent from duty',                      false, 20),
  ('STAFF_CONDUCT',    'STAFF_CONDUCT.HARASSMENT',      'Harassment or abuse',                         true,  30),
  ('FINANCIAL',        'FINANCIAL.PAYMENT_DELAY',       'Payment delayed',                             false, 10),
  ('FINANCIAL',        'FINANCIAL.WRONG_CHARGE',        'Wrong fee or charge',                         false, 20),
  ('SYSTEM',           'SYSTEM.ONLINE_SERVICE',         'Website or online service not working',       false, 10),
  ('SYSTEM',           'SYSTEM.SMS',                    'SMS service problem',                         false, 20),
  ('PROCUREMENT',      'PROCUREMENT.TENDER',            'Tender process irregularity',                 false, 10),
  ('PROCUREMENT',      'PROCUREMENT.SUPPLIER_PAYMENT',  'Supplier payment delayed',                    false, 20),
  ('FRAUD_CORRUPTION', 'FRAUD_CORRUPTION.BRIBE',        'Request for a bribe or unofficial payment',   true,  10),
  ('FRAUD_CORRUPTION', 'FRAUD_CORRUPTION.MISUSE',       'Misuse of public resources',                  true,  20)
) AS sub(parent_code, code, name_en, is_sensitive, sort_order)
JOIN "category" parent ON parent."code" = sub.parent_code;
