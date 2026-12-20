-- Evidence attached by investigators while working a complaint.
CREATE TABLE "complaint_investigator_attachment" (
    "id" UUID NOT NULL,
    "complaint_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "media_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "storage_key" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_investigator_attachment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "complaint_investigator_attachment_size_positive" CHECK ("size_bytes" > 0)
);

CREATE UNIQUE INDEX "complaint_investigator_attachment_storage_key_key"
    ON "complaint_investigator_attachment"("storage_key");
CREATE INDEX "complaint_investigator_attachment_complaint_id_created_at_idx"
    ON "complaint_investigator_attachment"("complaint_id", "created_at");

ALTER TABLE "complaint_investigator_attachment"
    ADD CONSTRAINT "complaint_investigator_attachment_complaint_id_fkey"
    FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "complaint_investigator_attachment"
    ADD CONSTRAINT "complaint_investigator_attachment_uploaded_by_id_fkey"
    FOREIGN KEY ("uploaded_by_id") REFERENCES "staff_user"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
