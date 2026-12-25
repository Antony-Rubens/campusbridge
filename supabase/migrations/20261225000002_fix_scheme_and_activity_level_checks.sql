-- Phase 1, migration 2: fix CHECK constraints that do not match the app.
-- Status: NOT APPLIED. Review first, then run in Supabase.
--
-- 1. batches.scheme allowed '2019' and '2025', but the app uses '2019' and
--    '2024' (see frontend/lib/supabase.ts, Scheme type) and ktu_rules has only
--    2019/2024 rules. The 2 live batches with '2025' have no matching rules and
--    get 0 points. They are changed to '2024'.
--    Note: students in those batches keep their own profiles.scheme value.
--    Check them by hand after this migration.
--
-- 2. events.activity_level allowed university, but the app form offers
--    college | zonal | state | national | international.
--    No live event uses 'university' today (3 are college, 1 is NULL). The
--    update below keeps the migration safe for other environments.

-- batches.scheme -> 2019 | 2024
alter table public.batches drop constraint if exists batches_scheme_check;
update public.batches set scheme = '2024' where scheme = '2025';
alter table public.batches
  add constraint batches_scheme_check check (scheme in ('2019', '2024'));

-- events.activity_level -> college | zonal | state | national | international
alter table public.events drop constraint if exists events_activity_level_check;
update public.events set activity_level = 'state' where activity_level = 'university';
alter table public.events
  add constraint events_activity_level_check
  check (activity_level in ('college', 'zonal', 'state', 'national', 'international'));
