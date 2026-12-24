-- Restore values expected by the Prisma ComplaintStatus enum when a database drifted.
-- Existing values and complaint rows are preserved.
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'UNDER_REVIEW';
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'AWAITING_INFORMATION';
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'RESOLUTION_PROPOSED';
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'DECISION_MADE';
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'RESOLVED';
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'ESCALATED';
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'WITHDRAWN';
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'DUPLICATE';
ALTER TYPE "complaint_status" ADD VALUE IF NOT EXISTS 'APPEALED';
