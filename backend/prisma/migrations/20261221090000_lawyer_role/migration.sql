-- Legal officers: sit on case committees and see only those cases (never lead an investigation).
-- Kept apart from its permissions: a new enum value cannot be used in the same transaction.
ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'LAWYER';
