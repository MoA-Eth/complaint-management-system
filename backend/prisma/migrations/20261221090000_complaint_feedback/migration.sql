-- CreateTable
CREATE TABLE "complaint_feedback" (
    "id" UUID NOT NULL,
    "complaint_id" UUID NOT NULL,
    "rating" SMALLINT NOT NULL,
    "comment" VARCHAR(2000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "complaint_feedback_complaint_id_created_at_idx" ON "complaint_feedback"("complaint_id", "created_at");

-- AddForeignKey
ALTER TABLE "complaint_feedback" ADD CONSTRAINT "complaint_feedback_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- 1 Very dissatisfied ... 5 Very satisfied.
ALTER TABLE "complaint_feedback" ADD CONSTRAINT "complaint_feedback_rating_check" CHECK ("rating" BETWEEN 1 AND 5);
