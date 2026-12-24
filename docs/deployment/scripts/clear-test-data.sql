-- Clears test data before real use. See docs/deployment/clear-test-data.md for the steps,
-- including the backup to take first. Runs in one transaction: any error changes nothing.
--
-- Deleted: every report/case and what hangs off it (evidence records, notes, replies, feedback,
-- committee members and opinions, decision responses, notifications), the SMS message log,
-- the reference number counter (the next case is CMP-<year>-00000001), and the demo and test
-- staff accounts (@demo.local, e2e-...).
-- Kept: other staff accounts, categories, work units, holidays, SLA targets, role permissions,
-- and the audit log (append-only by design).
-- Evidence files on disk are removed separately (see the doc).

\set ON_ERROR_STOP on
BEGIN;

\echo 'Before:'
SELECT (SELECT count(*) FROM complaint) AS cases,
       (SELECT count(*) FROM complaint_attachment) AS evidence_files,
       (SELECT count(*) FROM notification) AS notifications,
       (SELECT count(*) FROM sms_message) AS sms_log,
       (SELECT count(*) FROM staff_user) AS staff_accounts;

-- Every table that points to a case is emptied with it.
TRUNCATE complaint CASCADE;
TRUNCATE sms_message;
DELETE FROM reference_counter;

\echo 'Staff accounts being removed:'
SELECT email FROM staff_user
 WHERE email ILIKE '%@demo.local' OR email ILIKE 'e2e-%' ORDER BY email;
DELETE FROM staff_user WHERE email ILIKE '%@demo.local' OR email ILIKE 'e2e-%';

\echo 'After:'
SELECT (SELECT count(*) FROM complaint) AS cases,
       (SELECT count(*) FROM sms_message) AS sms_log,
       (SELECT count(*) FROM staff_user) AS staff_accounts;
\echo 'Staff accounts kept (check that every one is real):'
SELECT email FROM staff_user ORDER BY email;

COMMIT;
