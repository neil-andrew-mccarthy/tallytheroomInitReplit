-- Demo data for trying out the app (development database only).
-- Adds 3 events, 40 contacts and ~55 registrations to the first workspace.
-- Every record is tagged 'dummy-data' so remove-dummy-data.sql can delete it cleanly.
-- Safe to run more than once: it clears old demo data first.
--
-- Run:    psql "$DATABASE_URL" -f scripts/dummy-data.sql
-- Remove: psql "$DATABASE_URL" -f scripts/remove-dummy-data.sql

BEGIN;

\i scripts/remove-dummy-data.sql

-- Events: two upcoming (live), one in the past (closed).
INSERT INTO events (organisation_id, title, slug, starts_at, ends_at, venue, price_pence, capacity, status, description, cost_pence, created_by)
SELECT o.id, e.title, e.slug, now() + e.starts, now() + e.starts + interval '3 hours', e.venue, e.price, e.capacity, e.status, e.description, e.cost, 'dummy-data'
FROM (SELECT id FROM organisations ORDER BY id LIMIT 1) o,
(VALUES
  ('Leading Difficult Conversations', 'demo-leading-difficult-conversations', interval '10 days', 'The Studio, Manchester', 9500, 45, 'live', 'A practical half-day for new managers.', 60000),
  ('Presenting with Confidence', 'demo-presenting-with-confidence', interval '21 days', 'Online', 4500, 25, 'live', 'Small-group coaching on structure and delivery.', 15000),
  ('Time Management for Teams', 'demo-time-management-for-teams', interval '-24 days', 'Leeds Business Hub', 7500, 20, 'closed', 'Tools and habits for busy teams.', 40000)
) AS e(title, slug, starts, venue, price, capacity, status, description, cost);

-- 40 contacts with made-up names at example.com addresses.
INSERT INTO contacts (organisation_id, email, first_name, last_name, company, job_title, tags, warmth_score)
SELECT o.id,
       lower(f.name || '.' || l.name) || '@example.com',
       f.name, l.name,
       (ARRAY['Northwind Ltd', 'Brightside Care', 'Harbour & Co', 'Oakfield Schools', 'Pennine Logistics'])[1 + (f.i + l.i) % 5],
       (ARRAY['Team Lead', 'HR Manager', 'Operations Manager', 'Director', 'Coordinator'])[1 + (f.i * l.i) % 5],
       ARRAY['dummy-data'],
       10 + ((f.i * 8 + l.i) * 17) % 90
FROM (SELECT id FROM organisations ORDER BY id LIMIT 1) o,
     unnest(ARRAY['Amelia', 'Oliver', 'Priya', 'James', 'Sophie', 'Daniel', 'Grace', 'Mohammed']) WITH ORDINALITY AS f(name, i),
     unnest(ARRAY['Hughes', 'Patel', 'Clarke', 'Evans', 'Wright']) WITH ORDINALITY AS l(name, i);

-- Recent registrations, spread across the last 13 days so the 7-day chart has a shape.
-- (days_ago, how many signups that day)
WITH contacts_numbered AS (
  SELECT id, organisation_id, row_number() OVER (ORDER BY id) AS n
  FROM contacts WHERE 'dummy-data' = ANY(tags)
),
plan AS (
  SELECT d.days_ago, row_number() OVER (ORDER BY d.days_ago DESC, g) AS seq
  FROM (VALUES (12, 2), (10, 4), (8, 3), (6, 2), (5, 5), (4, 3), (3, 8), (2, 6), (1, 4), (0, 7)) AS d(days_ago, how_many),
       generate_series(1, d.how_many) AS g
)
INSERT INTO registrations (organisation_id, event_id, contact_id, status, amount_paid_pence, created_at)
SELECT c.organisation_id,
       ev.id,
       c.id,
       CASE WHEN p.seq IN (20, 33) THEN 'cancelled' WHEN p.seq = 40 THEN 'waitlisted' ELSE 'confirmed' END,
       ev.price_pence,
       -- a daytime hour in UK time on that day, never in the future
       least(
         (date_trunc('day', now() AT TIME ZONE 'Europe/London') - p.days_ago * interval '1 day' + (8 + (p.seq * 7) % 13) * interval '1 hour') AT TIME ZONE 'Europe/London',
         now() - interval '5 minutes'
       )
FROM plan p
JOIN contacts_numbered c ON c.n = ((p.seq - 1) % 40) + 1
JOIN events ev ON ev.created_by = 'dummy-data'
  AND ev.slug = CASE WHEN p.seq <= 40 THEN 'demo-leading-difficult-conversations' ELSE 'demo-presenting-with-confidence' END;

-- The past event: 12 people, registered about a month ago; 10 attended, 2 no-shows.
INSERT INTO registrations (organisation_id, event_id, contact_id, status, amount_paid_pence, created_at)
SELECT c.organisation_id, ev.id, c.id,
       CASE WHEN c.n <= 10 THEN 'attended' ELSE 'no_show' END,
       ev.price_pence,
       now() - interval '32 days' + c.n * interval '5 hours'
FROM (SELECT id, organisation_id, row_number() OVER (ORDER BY id DESC) AS n FROM contacts WHERE 'dummy-data' = ANY(tags)) c
JOIN events ev ON ev.created_by = 'dummy-data' AND ev.slug = 'demo-time-management-for-teams'
WHERE c.n <= 12;

COMMIT;
