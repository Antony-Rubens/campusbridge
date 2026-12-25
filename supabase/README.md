# Supabase migrations

These SQL files fix the gaps found in the live Supabase project
(`xqwfruznuwqkfmbbjhuk`). They are written from `docs/DB_SCHEMA.md` and the
inspection queries in `docs/db/inspect.sql`.

**Status: NOT APPLIED.** Review the SQL before you run it.

## Files (run in this order)

1. `migrations/20261225000001_enable_rls_and_fix_policies.sql`
   - Enables RLS on `certificates`, `activity_point_records`, `ktu_rules`.
   - Fixes unsafe policies on `profiles`, `community_members`, `certificates`,
     `activity_point_records`, `notifications`.
   - Removes duplicate policies on `certificates` and `event_registrations`.
   - Adds helper functions `is_community_admin(uuid)` and hardens
     `get_my_role()` and `get_my_coordinator_id()`.
2. `migrations/20261225000002_fix_scheme_and_activity_level_checks.sql`
   - `batches.scheme`: CHECK changed to `2019 | 2024`; the 2 batches with `2025`
     are changed to `2024`.
   - `events.activity_level`: CHECK changed to add `zonal` and `state`.
3. `migrations/20261225000003_secure_legacy_functions.sql`
   - Adds a `system_admin` check to `advance_batch_semester`.
   - Restricts `mark_certificate_file_deleted` to system admin or the student's
     faculty coordinator.
   - Drops the broken `calculate_suggested_points`.
   - Hardens `handle_new_user` with a fixed `search_path`.
4. `migrations/20261225000004_fix_storage_policies.sql`
   - Rewrites the `certificates` bucket policies to match the real object path
     `certificates/<user-id>/<file>`.
   - Drops the loose "Allow authenticated uploads ..." policies.

## How to apply (after review)

Option A: Supabase Dashboard → SQL Editor. Open each file in order, paste, run.

Option B: Supabase CLI:

```bash
npx supabase link --project-ref xqwfruznuwqkfmbbjhuk
npx supabase db push
```

## Important

- This project has no earlier migration history in the repo. These files change
  objects that already exist in Supabase. They do **not** create the whole
  schema from zero.
- Do **not** run `supabase db reset` against the live project. There is no full
  baseline migration yet, so a reset would remove the existing tables and data.
- Before applying, make a backup: Supabase Dashboard → Database → Backups.
- After applying, test these flows by hand:
  - Student login, profile edit, community join/leave
  - Community create (creator becomes admin), member role change, member remove
  - Event create with `zonal` and `state` level
  - Certificate upload (Storage upload), faculty review approve/reject, file open
  - Admin batch create with scheme `2024`
  - Admin KTU rules edit
  - Notifications show for approve/reject, community approval, scout invite

## After applying

Update the RLS section in `docs/DB_SCHEMA.md` and remove the fixed items from
"Problems found". Write a baseline migration for a fresh database in Phase 2.
