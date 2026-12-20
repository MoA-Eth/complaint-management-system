-- Staff can ask the administrators for a new password from the sign-in page.
ALTER TABLE "staff_user" ADD COLUMN "reset_requested_at" TIMESTAMPTZ(3);
