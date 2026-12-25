# Supabase migrations

These SQL files fix the gaps found in the live Supabase project
(`xqwfruznuwqkfmbbjhuk`). They are written from `docs/DB_SCHEMA.md` and the
inspection queries in `docs/db/inspect.sql`.

**Status: files 1-4 APPLIED to project `xqwfruznuwqkfmbbjhuk` on 2026-12-25.**
All 4 files ran in one session. A 46-case SQL policy test passed 100%.
Manual browser tests (Google login flows) were not run; see "Verification" below.

**Phase 2 file 5 is APPLIED to project `xqwfruznuwqkfmbbjhuk` on 2026-12-26.**
Verified after apply: FK `profiles_id_fkey` removed, `handle_new_user` updated
with a fixed `search_path`, link logic tested inside a rolled-back transaction.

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
5. `migrations/20261226000001_allow_pending_profiles.sql` (Phase 2, APPLIED)
   - Drops the FK `profiles.id -> auth.users.id`. An admin CSV import can now
     create a pending profile (random id) before the person signs in.
   - Updates `handle_new_user()`: on the first Google sign-in, a pending profile
     with the same email takes the new auth user id. Else a new row is inserted.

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

## Verification (2026-12-25, after apply)

DB checks made with read-only queries:
- RLS is ON for `certificates`, `activity_point_records`, `ktu_rules`.
- Policy counts: profiles 4, community_members 4, certificates 3, activity_point_records 2, ktu_rules 4, notifications 3, event_registrations 3.
- `batches.scheme` CHECK is `2019 | 2024`; the 2 old `2025` batches are now `2024`.
- `events.activity_level` CHECK includes `zonal` and `state`.
- Secured functions exist with `search_path = ''`; `calculate_suggested_points` is dropped.
- Storage policies on `objects`: `cert_upload`, `cert_view`, `cert_delete` for `authenticated`; loose upload/read policies removed.

Policy tests run in SQL as simulated users (JWT claims + `authenticated`/`anon` role, with rollback):
46 of 46 passed. Covered: profile self-edit and role-change block, profile
isolation, community join/leave, admin role restrictions, cross-community admin
block, certificate insert/update/read rules, faculty coordinator vs other
faculty, point records, ktu_rules read/edit, event create with zonal/state,
batch create 2024 and reject 2025, notifications by coordinator/admin/inviter
and blocks, storage own-folder upload and view isolation, secured functions.

Not covered (needs a browser with real Google accounts): login page and OAuth
callback, UI rendering, file picker upload end to end. Test those by hand.

## Still open after Phase 1

- No baseline migration for a fresh database (Phase 2).
- `handle_new_user()` and `create_activity_summary()` are still executable by
  `anon`, but they return `trigger` and cannot be called as RPC. No action needed.
- Legacy unused tables stay: `activity_point_summary`, `audit_log`,
  `faculty_coordinator_requests`.
- Admin CSV import fix is in file 5 (applied).
- `docs/DB_SCHEMA.md` has the pre-fix inspection notes; see this file and the
  migrations for the current policy set.
