-- Removes everything added by dummy-data.sql. Real data is never touched:
-- only events created by 'dummy-data' and contacts tagged 'dummy-data' are deleted
-- (their registrations are removed automatically with them).
--
-- Run: psql "$DATABASE_URL" -f scripts/remove-dummy-data.sql

DELETE FROM events WHERE created_by = 'dummy-data';
DELETE FROM contacts WHERE 'dummy-data' = ANY(tags);
