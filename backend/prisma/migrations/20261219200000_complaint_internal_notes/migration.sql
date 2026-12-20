-- Shared internal investigation notes for complaint investigators.
CREATE TABLE "complaint_internal_note" (
    "id" UUID NOT NULL,
    "complaint_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "note" VARCHAR(5000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_internal_note_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "complaint_internal_note_note_not_blank" CHECK (btrim("note") <> '')
);

CREATE INDEX "complaint_internal_note_complaint_id_created_at_idx"
    ON "complaint_internal_note"("complaint_id", "created_at");

ALTER TABLE "complaint_internal_note"
    ADD CONSTRAINT "complaint_internal_note_complaint_id_fkey"
    FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "complaint_internal_note"
    ADD CONSTRAINT "complaint_internal_note_author_id_fkey"
    FOREIGN KEY ("author_id") REFERENCES "staff_user"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
