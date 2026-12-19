-- Add complaint-worker roles that use the same access as OFFICER.
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'AUDITOR';
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'LAWYER';
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'COMMITTEE';
