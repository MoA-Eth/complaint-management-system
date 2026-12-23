CREATE TABLE "complaint_decision_response" (
    "id" UUID NOT NULL,
    "complaint_id" UUID NOT NULL,
    "decision_taken" TEXT NOT NULL,
    "decision_date" DATE NOT NULL,
    "remark" VARCHAR(4000),
    "recorded_by_id" UUID NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_decision_response_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "complaint_decision_response_complaint_id_fkey"
      FOREIGN KEY ("complaint_id") REFERENCES "complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "complaint_decision_response_recorded_by_id_fkey"
      FOREIGN KEY ("recorded_by_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "complaint_decision_response_complaint_id_recorded_at_idx"
  ON "complaint_decision_response"("complaint_id", "recorded_at");