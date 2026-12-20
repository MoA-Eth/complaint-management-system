-- Restore complaint-worker roles retained by the current staff-role Prisma enum.
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'LAWYER';
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'COMMITTEE';
